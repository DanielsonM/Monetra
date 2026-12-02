import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { listarAplicacoes, type Aplicacao } from "../../database/dbGestor/dbAplicacoes";

const moeda = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function valorNumerico(texto: string) {
  const normalizado = texto.replace(/\s/g, "").replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "");
  const valor = Number.parseFloat(normalizado);
  return Number.isFinite(valor) ? valor : 0;
}

export default function CalculadoraAplicacoes() {
  const router = useRouter();
  const [aplicacoes, setAplicacoes] = useState<Aplicacao[]>([]);
  const [selecionadas, setSelecionadas] = useState<number[]>([]);
  const [gasto, setGasto] = useState("");
  const [erro, setErro] = useState(false);
  const [modo, setModo] = useState<"gasto" | "diferenca">("gasto");
  const [aplicacaoBaseId, setAplicacaoBaseId] = useState<number | null>(null);
  const [aplicacaoSubtrairId, setAplicacaoSubtrairId] = useState<number | null>(null);
  const [alvoSelecao, setAlvoSelecao] = useState<"base" | "subtrair">("base");

  useFocusEffect(useCallback(() => {
    let ativa = true;
    setSelecionadas([]);
    setGasto("");
    setErro(false);
    setModo("gasto");
    setAplicacaoBaseId(null);
    setAplicacaoSubtrairId(null);
    setAlvoSelecao("base");
    void listarAplicacoes().then((lista) => {
      if (ativa) setAplicacoes(lista);
    }).catch((e) => {
      console.error("Não foi possível carregar as aplicações para a simulação.", e);
      if (ativa) setErro(true);
    });
    return () => {
      ativa = false;
      setSelecionadas([]);
      setGasto("");
      setAplicacaoBaseId(null);
      setAplicacaoSubtrairId(null);
    };
  }, []));

  const totalSelecionado = useMemo(() => aplicacoes.reduce((total, item) =>
    selecionadas.includes(item.id) ? total + item.valor : total, 0), [aplicacoes, selecionadas]);
  const restante = totalSelecionado - valorNumerico(gasto);
  const aplicacaoBase = aplicacoes.find((item) => item.id === aplicacaoBaseId);
  const aplicacaoSubtrair = aplicacoes.find((item) => item.id === aplicacaoSubtrairId);
  const diferenca = (aplicacaoBase?.valor ?? 0) - (aplicacaoSubtrair?.valor ?? 0);
  const todasSelecionadas = aplicacoes.length > 0 && selecionadas.length === aplicacoes.length;

  const alternar = (id: number) => setSelecionadas((atuais) =>
    atuais.includes(id) ? atuais.filter((selecionado) => selecionado !== id) : [...atuais, id]);
  const alternarTodas = () => setSelecionadas(todasSelecionadas ? [] : aplicacoes.map((item) => item.id));
  const selecionarAplicacao = (id: number) => {
    if (alvoSelecao === "base") {
      setAplicacaoBaseId(id);
      setAlvoSelecao("subtrair");
    } else {
      setAplicacaoSubtrairId(id);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.cabecalho}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace("/ferramentas")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={27} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.titulo}>Aplicações</Text>
      </View>
      <View style={styles.modosescolha}>
        <TouchableOpacity style={[styles.modoBotao, modo === "gasto" && styles.modoAtivo]} onPress={() => setModo("gasto")}><Text style={[styles.modoTexto, modo === "gasto" && styles.modoTextoAtivo]}>Simular gasto</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.modoBotao, modo === "diferenca" && styles.modoAtivo]} onPress={() => setModo("diferenca")}><Text style={[styles.modoTexto, modo === "diferenca" && styles.modoTextoAtivo]}>Comparar saldos</Text></TouchableOpacity>
      </View>
      <Text style={styles.ajuda}>{modo === "gasto" ? "Escolha as aplicações que pretende usar e informe o valor do possível gasto." : "Selecione duas aplicações para calcular a diferença entre os saldos."}</Text>

      {modo === "gasto" ? <View style={styles.secaoTopo}>
        <Text style={styles.secaoTitulo}>Aplicações</Text>
        <TouchableOpacity onPress={alternarTodas} disabled={aplicacoes.length === 0} accessibilityRole="button">
          <Text style={[styles.link, aplicacoes.length === 0 && styles.desabilitado]}>{todasSelecionadas ? "Desmarcar todos" : "Selecionar todos"}</Text>
        </TouchableOpacity>
      </View> : <View style={styles.secaoTopo}><Text style={styles.secaoTitulo}>{alvoSelecao === "base" ? "Selecione a aplicação base" : "Selecione a aplicação a subtrair"}</Text></View>}

      {modo === "diferenca" && <View style={styles.seletores}>
        <TouchableOpacity style={[styles.seletor, alvoSelecao === "base" && styles.seletorAtivo]} onPress={() => setAlvoSelecao("base")} accessibilityRole="button" accessibilityState={{ selected: alvoSelecao === "base" }}>
          <Text style={styles.seletorRotulo}>APLICAÇÃO BASE</Text>
          <View style={styles.seletorLinha}><Text style={[styles.seletorNome, !aplicacaoBase && styles.seletorPlaceholder]} numberOfLines={1}>{aplicacaoBase?.banco ?? "Escolher aplicação"}</Text><Ionicons name="chevron-down" size={18} color="#777777" /></View>
          {aplicacaoBase && <Text style={styles.seletorValor}>{moeda(aplicacaoBase.valor)}</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={[styles.seletor, alvoSelecao === "subtrair" && styles.seletorAtivo]} onPress={() => setAlvoSelecao("subtrair")} accessibilityRole="button" accessibilityState={{ selected: alvoSelecao === "subtrair" }}>
          <Text style={styles.seletorRotulo}>SUBTRAIR APLICAÇÃO</Text>
          <View style={styles.seletorLinha}><Text style={[styles.seletorNome, !aplicacaoSubtrair && styles.seletorPlaceholder]} numberOfLines={1}>{aplicacaoSubtrair?.banco ?? "Escolher aplicação"}</Text><Ionicons name="chevron-down" size={18} color="#777777" /></View>
          {aplicacaoSubtrair && <Text style={styles.seletorValor}>{moeda(aplicacaoSubtrair.valor)}</Text>}
        </TouchableOpacity>
      </View>}

      <FlatList
        data={aplicacoes}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.lista}
        ListEmptyComponent={<View style={styles.vazio}><Text style={styles.vazioTexto}>{erro ? "Não foi possível carregar as aplicações." : "Nenhuma aplicação cadastrada."}</Text></View>}
        renderItem={({ item }) => {
          const marcado = selecionadas.includes(item.id);
          if (modo === "diferenca") {
            const desabilitada = alvoSelecao === "base" ? aplicacaoSubtrairId === item.id : aplicacaoBaseId === item.id;
            const selecionada = alvoSelecao === "base" ? aplicacaoBaseId === item.id : aplicacaoSubtrairId === item.id;
            return <TouchableOpacity style={[styles.item, desabilitada && styles.itemDesabilitado]} onPress={() => selecionarAplicacao(item.id)} disabled={desabilitada} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Selecionar ${item.banco} como ${alvoSelecao === "base" ? "aplicação base" : "aplicação a subtrair"}`}><View style={styles.info}><Text style={styles.banco} numberOfLines={1}>{item.banco}</Text><Text style={styles.saldoLabel}>Saldo da aplicação</Text></View><Text style={styles.saldo}>{moeda(item.valor)}</Text><Ionicons name={selecionada ? "checkmark-circle" : "chevron-forward"} size={21} color={selecionada ? "#1565C0" : "#9E9E9E"} /></TouchableOpacity>;
          }
          return (
            <TouchableOpacity style={styles.item} onPress={() => alternar(item.id)} activeOpacity={0.75} accessibilityRole="checkbox" accessibilityState={{ checked: marcado }}>
              <View style={[styles.checkbox, marcado && styles.checkboxMarcado]}>{marcado && <Ionicons name="checkmark" size={17} color="#FFFFFF" />}</View>
              <View style={styles.info}><Text style={styles.banco} numberOfLines={1}>{item.banco}</Text><Text style={styles.saldoLabel}>Saldo disponível</Text></View>
              <Text style={styles.saldo}>{moeda(item.valor)}</Text>
            </TouchableOpacity>
          );
        }}
      />

      {modo === "gasto" ? <View style={styles.painel}>
        <View style={styles.linha}><Text style={styles.rotulo}>Total selecionado</Text><Text style={styles.total}>{moeda(totalSelecionado)}</Text></View>
        <Text style={styles.labelInput}>Valor do possível gasto</Text>
        <View style={styles.inputContainer}>
          <Text style={styles.prefixo}>R$</Text>
          <TextInput style={styles.input} value={gasto} onChangeText={(valor) => setGasto(valor.replace(/[^\d,]/g, ""))} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor="#9E9E9E" accessibilityLabel="Valor do possível gasto" />
        </View>
        <View style={[styles.resultado, restante < 0 && styles.resultadoNegativo]}>
          <View><Text style={styles.resultadoLabel}>{restante < 0 ? "Valor que falta" : "Sobrará após o gasto"}</Text><Text style={[styles.resultadoValor, restante < 0 && styles.valorNegativo]}>{moeda(Math.abs(restante))}</Text></View>
          <Ionicons name={restante < 0 ? "alert-circle-outline" : "wallet-outline"} size={27} color={restante < 0 ? "#C62828" : "#1565C0"} />
        </View>
        <Text style={styles.nota}>Simulação informativa. Nenhum saldo ou lançamento será alterado.</Text>
      </View> : <View style={styles.painelComparacao}>
        <Text style={styles.tituloConta}>Resultado da comparação</Text>
        <View style={styles.contaLinha}><View style={styles.contaTexto}><Text style={styles.contaRotulo}>Aplicação base</Text><Text style={styles.contaNome} numberOfLines={1}>{aplicacaoBase?.banco ?? "Selecione uma aplicação"}</Text></View><Text style={styles.contaValor}>{aplicacaoBase ? moeda(aplicacaoBase.valor) : "—"}</Text></View>
        <View style={styles.contaOperacao}><Ionicons name="remove" size={19} color="#777777" /><Text style={styles.contaRotulo}>Subtrair aplicação</Text></View>
        <View style={styles.contaLinha}><View style={styles.contaTexto}><Text style={styles.contaNome} numberOfLines={1}>{aplicacaoSubtrair?.banco ?? "Selecione outra aplicação"}</Text></View><Text style={styles.contaValor}>{aplicacaoSubtrair ? moeda(aplicacaoSubtrair.valor) : "—"}</Text></View>
        <View style={[styles.resultado, diferenca < 0 && styles.resultadoNegativo]}><View><Text style={styles.resultadoLabel}>Diferença</Text><Text style={[styles.resultadoValor, diferenca < 0 && styles.valorNegativo]}>{aplicacaoBase && aplicacaoSubtrair ? moeda(diferenca) : "Aguardando seleção"}</Text></View><Ionicons name="calculator-outline" size={27} color={diferenca < 0 ? "#C62828" : "#1565C0"} /></View>
        <Text style={styles.nota}>Cálculo informativo. Nenhum saldo será alterado.</Text>
      </View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5", paddingHorizontal: 18, paddingTop: 8 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  titulo: { fontSize: 24, fontWeight: "bold", color: "#1A1A1A" },
  ajuda: { color: "#666666", fontSize: 14, lineHeight: 20, marginBottom: 17 },
  modosescolha: { flexDirection: "row", backgroundColor: "#E8EDF3", borderRadius: 12, padding: 4, marginBottom: 12 },
  modoBotao: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 9 },
  modoAtivo: { backgroundColor: "#FFFFFF" },
  modoTexto: { color: "#666666", fontSize: 13, fontWeight: "600" },
  modoTextoAtivo: { color: "#1565C0" },
  secaoTopo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 9 },
  secaoTitulo: { fontSize: 15, color: "#222222", fontWeight: "700" },
  link: { color: "#1565C0", fontSize: 14, fontWeight: "600" },
  desabilitado: { color: "#AAAAAA" },
  lista: { paddingBottom: 12, flexGrow: 1 },
  item: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 13, padding: 13, marginBottom: 8, gap: 11 },
  seletores: { gap: 8, marginBottom: 14 },
  seletor: { backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1, borderColor: "#E1E5EA", padding: 12 },
  seletorAtivo: { borderColor: "#1565C0", backgroundColor: "#F5F9FF" },
  seletorRotulo: { color: "#777777", fontSize: 10, fontWeight: "700", letterSpacing: 0.6, marginBottom: 5 },
  seletorLinha: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  seletorNome: { flex: 1, color: "#222222", fontSize: 15, fontWeight: "600" },
  seletorPlaceholder: { color: "#999999", fontWeight: "400" },
  seletorValor: { color: "#1565C0", fontSize: 12, fontWeight: "600", marginTop: 4 },
  checkbox: { width: 23, height: 23, borderRadius: 6, borderWidth: 1.5, borderColor: "#9E9E9E", alignItems: "center", justifyContent: "center" },
  checkboxMarcado: { borderColor: "#1565C0", backgroundColor: "#1565C0" },
  info: { flex: 1 },
  banco: { fontSize: 15, fontWeight: "600", color: "#222222" },
  saldoLabel: { fontSize: 12, color: "#888888", marginTop: 3 },
  saldo: { color: "#1565C0", fontSize: 14, fontWeight: "700" },
  itemDesabilitado: { opacity: 0.45 },
  vazio: { padding: 22, alignItems: "center" },
  vazioTexto: { color: "#777777", fontSize: 14, textAlign: "center" },
  painel: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, marginBottom: 10, shadowColor: "#000000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 3 },
  painelComparacao: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, marginBottom: 10, shadowColor: "#000000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 3 },
  tituloConta: { color: "#222222", fontSize: 15, fontWeight: "700", marginBottom: 12 },
  contaLinha: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 7 },
  contaTexto: { flex: 1 },
  contaRotulo: { color: "#777777", fontSize: 12 },
  contaNome: { color: "#222222", fontSize: 14, fontWeight: "600", marginTop: 2 },
  contaValor: { color: "#333333", fontSize: 14, fontWeight: "600" },
  contaOperacao: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: "#F0F0F0", paddingTop: 8, marginTop: 4 },
  linha: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 15 },
  rotulo: { color: "#555555", fontSize: 14 },
  total: { color: "#1565C0", fontSize: 17, fontWeight: "700" },
  labelInput: { color: "#333333", fontSize: 13, fontWeight: "600", marginBottom: 7 },
  inputContainer: { flexDirection: "row", alignItems: "center", backgroundColor: "#F5F7FA", borderWidth: 1, borderColor: "#E1E5EA", borderRadius: 11, paddingHorizontal: 12 },
  prefixo: { color: "#555555", fontSize: 16, fontWeight: "600", marginRight: 8 },
  input: { flex: 1, height: 48, fontSize: 19, color: "#222222" },
  resultado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#EAF3FF", borderRadius: 12, padding: 13, marginTop: 13 },
  resultadoNegativo: { backgroundColor: "#FDECEC" },
  resultadoLabel: { color: "#555555", fontSize: 12 },
  resultadoValor: { color: "#1565C0", fontSize: 21, fontWeight: "bold", marginTop: 3 },
  valorNegativo: { color: "#C62828" },
  nota: { color: "#888888", fontSize: 11, textAlign: "center", marginTop: 10 },
});
