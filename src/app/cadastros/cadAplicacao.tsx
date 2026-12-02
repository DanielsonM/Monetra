import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import InfoButton from "../../components/infoButton";
import { atualizarAplicacao, buscarAplicacao, inserirAplicacao } from "../../database/dbGestor/dbAplicacoes";
import { listarBancos, type Banco } from "../../database/dbGestor/dbBancos";
import SeletorBanco from "../../components/seletorBanco";
import SeletorTags from "../../components/seletorTags";
import { lerTags } from "../../database/dbGestor/dbTags";

const formatarValor = (texto: string) => {
  const digitos = texto.replace(/\D/g, "").slice(0, 12);
  if (!digitos) return "";
  return (Number(digitos) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const valorParaNumero = (texto: string) => Number(texto.replace(/\./g, "").replace(",", ".")) || 0;
const numeroParaTexto = (valor: number) => (valor * 100).toFixed(0);

export default function CadAplicacao() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const idEdicao = id ? Number(id) : null;
  const editando = idEdicao !== null;
  const [bancoId, setBancoId] = useState<number | null>(null);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [valor, setValor] = useState("");
  const [observacao, setObservacao] = useState("");
  const [tagsIds, setTagsIds] = useState<number[]>([]);
  const [carregando, setCarregando] = useState(editando);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (idEdicao === null) return;
    let ativo = true;
    buscarAplicacao(idEdicao)
      .then((aplicacao) => {
        if (!ativo) return;
        if (!aplicacao) {
          Alert.alert("Erro", "Aplicação não encontrada.");
          router.back();
          return;
        }
        setBancoId(aplicacao.banco_id);
        setValor(formatarValor(numeroParaTexto(aplicacao.valor)));
        setObservacao(aplicacao.observacao ?? "");
        setTagsIds(lerTags(aplicacao.tags_ids));
      })
      .catch((erro) => {
        console.error(erro);
        Alert.alert("Erro", "Não foi possível carregar a aplicação.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => { ativo = false; };
  }, [idEdicao, router]);

  useFocusEffect(useCallback(() => {
    let ativo = true;
    listarBancos().then((lista) => { if (ativo) setBancos(lista); }).catch(console.error);
    return () => { ativo = false; };
  }, []));

  const salvar = async () => {
    const valorNumero = valorParaNumero(valor);
    if (bancoId === null || valorNumero <= 0) {
      Alert.alert("Atenção", "Selecione um banco cadastrado e informe um valor maior que zero.");
      return;
    }
    try {
      setSalvando(true);
      const dados = { bancoId, valor: valorNumero, observacao, tagsIds };
      if (idEdicao !== null) {
        await atualizarAplicacao(idEdicao, dados);
        Alert.alert("Pronto", "Aplicação atualizada.");
      } else {
        await inserirAplicacao(dados);
        Alert.alert("Pronto", "Aplicação cadastrada.");
      }
      router.back();
    } catch (erro) {
      console.error(erro);
      Alert.alert("Erro", "Não foi possível salvar a aplicação.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.conteudo} keyboardShouldPersistTaps="handled">
      <View style={styles.cabecalho}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={28} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.titulo}>{editando ? "Editar aplicação" : "Nova aplicação"}</Text>
        <InfoButton compacto titulo="Aplicação financeira" texto="Cadastre o banco e o valor que você mantém aplicado. O total das aplicações aparece no card da tela inicial e não altera o saldo disponível." />
      </View>

      <Text style={styles.label}>Banco *</Text>
      <SeletorBanco bancos={bancos} valor={bancoId} onChange={setBancoId} placeholder="Selecione um banco" />
      {bancos.length === 0 && <TouchableOpacity style={styles.cadastrarBanco} onPress={() => router.push("/cadastros/cadBanco" as never)}>
        <Text style={styles.cadastrarBancoTexto}>Cadastre um banco para continuar</Text>
        <Ionicons name="chevron-forward" size={18} color="#00897B" />
      </TouchableOpacity>}

      <Text style={styles.label}>Valor aplicado *</Text>
      <View style={styles.campoValor}>
        <Text style={styles.prefixo}>R$</Text>
        <TextInput
          style={styles.inputValor}
          placeholder="0,00"
          keyboardType="number-pad"
          value={valor}
          onChangeText={(texto) => setValor(formatarValor(texto))}
        />
      </View>

      <SeletorTags selecionadas={tagsIds} onChange={setTagsIds} />

      <Text style={styles.label}>Observação</Text>
      <TextInput
        style={styles.inputObservacao}
        value={observacao}
        onChangeText={setObservacao}
        placeholder="Ex.: objetivo, prazo ou detalhes da aplicação"
        placeholderTextColor="#999999"
        multiline
        maxLength={500}
        textAlignVertical="top"
        accessibilityLabel="Observação da aplicação"
      />

      <TouchableOpacity style={[styles.botao, (salvando || carregando) && styles.botaoDesativado]} onPress={salvar} disabled={salvando || carregando}>
        <Text style={styles.botaoTexto}>{salvando ? "Salvando..." : editando ? "Salvar alterações" : "Salvar aplicação"}</Text>
      </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5", padding: 20 },
  conteudo: { flexGrow: 1, paddingBottom: 20 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
  titulo: { flex: 1, fontSize: 24, fontWeight: "bold", color: "#1A1A1A" },
  label: { fontSize: 14, color: "#666666", marginBottom: 6, marginTop: 14 },
  input: { backgroundColor: "#FFFFFF", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: "#1A1A1A" },
  campoValor: { backgroundColor: "#FFFFFF", borderRadius: 12, paddingHorizontal: 14, flexDirection: "row", alignItems: "center" },
  prefixo: { fontSize: 18, color: "#666666", marginRight: 8 },
  inputValor: { flex: 1, paddingVertical: 12, fontSize: 18, color: "#1A1A1A" },
  inputObservacao: { backgroundColor: "#FFFFFF", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 96, fontSize: 16, color: "#1A1A1A" },
  cadastrarBanco: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10 },
  cadastrarBancoTexto: { color: "#00897B", fontSize: 14, fontWeight: "600" },
  botao: { backgroundColor: "#00897B", borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 30 },
  botaoDesativado: { opacity: 0.6 },
  botaoTexto: { color: "#FFFFFF", fontSize: 17, fontWeight: "bold" },
});
