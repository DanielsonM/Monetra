// Execute com Node 22.13+: node --test tests/despesaPaga.test.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function carregar(arquivo, dependencias = {}) {
  const filename = path.join(__dirname, "..", arquivo);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  runInNewContext(outputText, {
    module, exports: module.exports, console,
    require: (nome) => {
      assert.ok(Object.hasOwn(dependencias, nome), `Dependência não preparada: ${nome}`);
      return dependencias[nome];
    },
  }, { filename });
  return module.exports;
}

const datas = carregar("src/utils/converterData.tsx");

function banco(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const fonte = readFileSync(path.join(__dirname, "../src/database/db.tsx"), "utf8");
  for (const tabela of ["despesas", "pagamentos", "grupos_parcelas"]) {
    sqlite.exec(fonte.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${tabela} \\([\\s\\S]*?\\);`))[0]);
  }
  const db = {
    runAsync: async (sql, params = []) => {
      const resultado = sqlite.prepare(sql).run(...params);
      return { changes: resultado.changes, lastInsertRowId: Number(resultado.lastInsertRowid) };
    },
    getFirstAsync: async (sql, params = []) => sqlite.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql, params = []) => sqlite.prepare(sql).all(...params),
    withTransactionAsync: async (acao) => {
      sqlite.exec("BEGIN");
      try { await acao(); sqlite.exec("COMMIT"); }
      catch (erro) { sqlite.exec("ROLLBACK"); throw erro; }
    },
  };
  const despesas = carregar("src/database/dbGestor/dbDespesas.tsx", {
    "../db": { getDb: async () => db },
    "../../utils/converterData": datas,
    "./dbTags": { lerTags: JSON.parse },
    "./dbReceitas": { totalReceitasRecebidas: async () => 1000 },
    "./dbParcelamentos": carregar("src/database/dbGestor/dbParcelamentos.ts"),
  });
  return { sqlite, despesas };
}

const dados = { nome: "Conta", valor: 100, provisao: "2099-11-20", data_emissao: "2099-11-01" };

test("marcar como paga na edição quita apenas o restante e preserva o pagamento ao editar novamente", async (t) => {
  const { despesas } = banco(t);
  const id = Number(await despesas.inserirDespesa(dados));
  await despesas.registrarPagamentoDespesa(id, 40);
  await despesas.atualizarDespesa(id, { ...dados, paga: true });
  const paga = await despesas.buscarDespesa(id);
  assert.equal(paga.pago, 1);
  assert.equal(paga.valor_pago, 100);
  assert.equal(await despesas.totalDespesasPagas(), 100);
  await despesas.atualizarDespesa(id, { ...dados, paga: true });
  await despesas.atualizarDespesa(id, dados);
  assert.equal(await despesas.totalDespesasPagas(), 100);
  assert.equal((await despesas.buscarDespesa(id)).pago, 1);
});

test("falha ao registrar a quitação reverte também a edição", async (t) => {
  const { sqlite, despesas } = banco(t);
  const id = Number(await despesas.inserirDespesa(dados));
  sqlite.exec("CREATE TRIGGER falha BEFORE INSERT ON pagamentos BEGIN SELECT RAISE(ABORT, 'falha de pagamento'); END;");
  await assert.rejects(despesas.atualizarDespesa(id, { ...dados, nome: "Alterada", paga: true }));
  const original = await despesas.buscarDespesa(id);
  assert.equal(original.nome, "Conta");
  assert.equal(original.pago, 0);
  assert.equal(await despesas.totalDespesasPagas(), 0);
});

test("quitar uma parcela não marca as outras como pagas", async (t) => {
  const { despesas } = banco(t);
  const id = Number(await despesas.inserirDespesasParceladas(dados, 2, "total"));
  await despesas.atualizarDespesa(id, { ...dados, valor: 50, parcelas: 2, paga: true });
  const parcelas = await despesas.listarDespesas();
  assert.equal(parcelas.filter((d) => d.pago === 1).length, 1);
  assert.equal(parcelas.filter((d) => d.pago === 0).length, 1);
  assert.equal(await despesas.totalDespesasPagas(), 50);
});

test("quitar uma despesa fixa preserva a renovação para o próximo período", async (t) => {
  const { despesas } = banco(t);
  const recorrente = { ...dados, fixa: true, frequencia: "mensal" };
  const id = Number(await despesas.inserirDespesa(recorrente));
  await despesas.atualizarDespesa(id, { ...recorrente, paga: true });
  const paga = await despesas.buscarDespesa(id);
  assert.equal(paga.pago, 1);
  assert.equal(paga.provisao, "2099-12-20");
  assert.equal(await despesas.totalDespesasPagas(), 100);
});

function notificacoes(despesas) {
  const estado = { despesas, apresentadas: [], agendadas: [], removidas: [], eventos: [], permitido: true };
  const api = {
    setNotificationHandler: (handler) => { estado.handler = handler; },
    getPresentedNotificationsAsync: async () => estado.apresentadas,
    dismissNotificationAsync: async (id) => { estado.removidas.push(id); },
    cancelAllScheduledNotificationsAsync: async () => { estado.eventos.push("cancelar"); estado.agendadas = []; },
    getPermissionsAsync: async () => ({ granted: estado.permitido, canAskAgain: false }),
    scheduleNotificationAsync: async (aviso) => { estado.agendadas.push(aviso); },
    SchedulableTriggerInputTypes: { DAILY: "daily", DATE: "date" },
  };
  estado.servico = carregar("src/services/notificacoes.tsx", {
    "expo-notifications": api,
    "react-native": { Platform: { OS: "ios" } },
    "../database/dbGestor/dbConfiguracoes": {
      carregarConfigNotificacao: async () => ({ horaInicio: 8, horaFim: 20, intervaloHoras: 6, diasAntesProvisao: 1, avisarAposProvisao: true }),
    },
    "../database/dbGestor/dbDespesas": {
      buscarDespesa: async (id) => estado.despesas.find((d) => d.id === id) ?? null,
      listarDespesas: async () => { estado.eventos.push("listar"); return estado.despesas; },
      renovarPendentes: async () => {},
    },
    "../database/dbGestor/dbReceitas": { listarReceitas: async () => [] },
    "../utils/converterData": datas,
  });
  return estado;
}

const aviso = (despesaId, provisao = dados.provisao) => ({
  request: { identifier: String(despesaId), content: { data: { despesaId, provisao } } },
});

test("sincronização cancela os avisos antigos, remove os exibidos e agenda só pendências", async () => {
  const estado = notificacoes([
    { ...dados, id: 1, pago: 1, valor_pago: 100 },
    { ...dados, id: 2, pago: 0, valor_pago: 40 },
  ]);
  estado.apresentadas = [aviso(1), aviso(2)];
  await estado.servico.sincronizarNotificacoes();
  assert.deepEqual(estado.eventos.slice(0, 2), ["cancelar", "listar"]);
  assert.deepEqual(estado.removidas, ["1"]);
  assert.ok(estado.agendadas.length > 0);
  assert.ok(estado.agendadas.every((a) => a.content.data.despesaId === 2));
  assert.ok(estado.agendadas.every((a) => a.content.body.includes("60,00")));
  estado.despesas[1].pago = 1;
  await estado.servico.sincronizarNotificacoes();
  assert.equal(estado.agendadas.length, 0);
});

test("avisos de despesa paga, removida ou vencimento antigo são suprimidos em primeiro plano", async () => {
  const estado = notificacoes([{ ...dados, id: 1, pago: 1 }, { ...dados, id: 2, pago: 0 }]);
  for (const notificacao of [aviso(1), aviso(3), aviso(2, "2099-10-20")]) {
    const comportamento = await estado.handler.handleNotification(notificacao);
    assert.equal(comportamento.shouldShowBanner, false);
    assert.equal(comportamento.shouldShowList, false);
    assert.equal(comportamento.shouldPlaySound, false);
  }
  assert.equal((await estado.handler.handleNotification(aviso(2))).shouldShowBanner, true);
  assert.equal((await estado.handler.handleNotification({ request: { content: { data: {} } } })).shouldShowBanner, true);
});

test("cancelamento dos lembretes ocorre mesmo sem permissão para novas notificações", async () => {
  const estado = notificacoes([{ ...dados, id: 1, pago: 1 }]);
  estado.permitido = false;
  estado.apresentadas = [aviso(1)];
  await estado.servico.sincronizarNotificacoes();
  assert.equal(estado.eventos[0], "cancelar");
  assert.deepEqual(estado.removidas, ["1"]);
  assert.equal(estado.agendadas.length, 0);
});
