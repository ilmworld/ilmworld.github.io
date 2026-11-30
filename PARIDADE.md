# Paridade com a versão antiga (Google AI Studio)

Objetivo: recriar na versão Claude todas as funções da versão antiga, mantendo o funcionamento
e corrigindo cálculos e falhas de segurança. Cada etapa vai ao ar em https://mr-pasto.github.io ao terminar.

Legenda: ✅ pronto · 🟡 parcial · ⬜ a fazer · 🔧 mudança proposital em relação à versão antiga

## Etapa 1 — Alimentos e Misturas ✅  *(aba antiga: "Misturas e Alimentos")*
- ✅ Banco de alimentos: MS, NDT, PB, EE, NNP, FDN, FDA, macro e microminerais, vitaminas A/D/E, aditivo
- ✅ Histórico de preços por data de vigência
- ✅ Reajuste de preços em lote (%), por categoria
- ✅ Estratégias: produto comercial pronto **ou** mistura formulada (ingredientes com inclusão % MS)
- ✅ Ficha nutricional proporcional da mistura, R$/ton MN, MS global
- ✅ Consumo-alvo (% PV), GMD esperado (fixo ou por estação), fornecido em sacos, ativa/inativa
- ✅ Log de alterações das estratégias
- 🔧 Preço da mistura acompanha o preço do alimento **na data** (antes ficava congelado no cadastro)

## Etapa 2 — Gestão de Lotes ✅
- ✅ Cadastro de lote (nome, entrada, cabeças, peso) — faltam idade, preço da @ de compra, origem, parceiro
- ✅ Estratégia nutricional vinculada (com data de vínculo)
- ✅ Filtros por parceiro e estratégia; totais (cabeças, peso médio)
- ✅ Ficha do lote: custo/cabeça, investimento, consumo MN, diária por cabeça e do lote
- ✅ Ajuste de rebanho (+/−) com observação
- ✅ Log de lotes e movimentações
- 🔧 Pesagem gera histórico e GMD real; não sobrescreve mais o peso do lote

## Etapa 3 — Gestão de Pastos ✅
- ✅ Cadastro (nome, retiro, área, capim) — faltam fazenda, vários capins com proporção, tipo de água, metros de cocho
- ✅ Pastejo rotacionado: nº de piquetes, nomes e dias de permanência
- ✅ Massa de forragem (ajuste rápido baixa/média/alta)
- ✅ Filtros: busca, retiro, espécie, faixa de lotação (UA/ha); totais de área e animais
- ✅ Ficha técnica do pasto
- 🔧 Lotação e "dias de capim" calculados com peso atual e crescimento (antes: massa ÷ 900)

## Etapa 4 — Salga e Movimentação ✅
- ✅ Registrar fornecimento (sacos/kg) — faltam múltiplas datas de uma vez e cabeças ajustáveis por pasto
- ✅ Consumo real calculado entre abastecimentos
- ✅ Central de movimentação: pastos ocupados/vazios, capacidade, suplementação prevista
- ✅ Mudar de pasto — faltam consumo e intervalo de fornecimento na troca
- ✅ Unificar lotes (média ponderada de peso)
- ✅ Apartar animais (parcial ou por brinco) criando novo lote

## Etapa 5 — Gestão Individual e Curral ✅
- ✅ Cadastro do animal: brinco, RFID, raça, sexo, nascimento, peso inicial, valor de compra, origem
- ✅ Consulta instantânea por brinco
- ✅ Relatório individual: trajetória (lotes/pastos), nutrição consumida, custo acumulado
- ✅ Pesagem individual no curral (coleta rápida, histórico, média coletada)
- 🔧 Banco preparado para dezenas de milhares de animais (consultas paginadas)

## Etapa 6 — Painel Zootécnico ✅
- ✅ Totais (rebanho, lotação média, pastos, peso médio)
- ✅ Filtros (data de entrada, suplemento, retiro, pasto, capim, faixa de peso)
- ✅ Consumo real × previsto por suplemento (faixas verde/amarelo/vermelho)
- ✅ Gráficos: lotação por pasto, fontes de água, rebanho por parceiro, espécies de capim

## Etapa 7 — Estoque e Misturador ✅
- ✅ Catálogo de itens (insumo / comercial), saldo, mínimo de alerta, preço médio
- ✅ Entradas (compra) e saídas (motivo) com extrato
- ✅ Misturador: batida MS → peso na balança (MN), ordem de adição, saldo em estoque
- ✅ Folha de batida multifórmulas, impressão/PDF e baixa automática no estoque
- ✅ Salga dá baixa no estoque

## Etapa 8 — Planejamento ✅
- ✅ Calendário nutricional (compromissos por lote, períodos nutricionais)
- ✅ Planejamento anual por lote (águas, transição, seca, transição) com projeção de ganho e custo
- ✅ Simulador — falta o comparador de vários cenários com períodos encadeados

## Etapa 9 — Fazenda, equipe e acesso ✅ *(banco Supabase, schema `mrpasto`)*
- ✅ Login no padrão do Mr. Control: administrador, técnico, capataz (usuário + senha) e equipe da fazenda (senha da fazenda)
- ✅ Cadastro de fazendas e pessoas, fazendas liberadas por pessoa, registro de atividades
- ✅ Dados compartilhados entre aparelhos, com sincronização incremental e fila sem internet
- 🔧 Senhas nunca visíveis nem guardadas no app (na versão antiga o painel admin mostrava senhas)

## Mudanças propositais feitas nas etapas 2–8 (para validar)
- Unificar/apartar recalculam a média de peso por média ponderada e reiniciam a medição do GMD real a partir dela.
- A pesagem do curral não sobrescreve o lote: a média dos animais pesados vira uma pesagem do lote.
- Lucro dos cenários e custo da @ incluem custo fixo por cabeça/dia (a versão antiga considerava só a nutrição).
- Salga, misturador e estoque são ligados: fornecimento e batida dão baixa automática; excluir o registro desfaz a baixa.
- Planejamento anual segue as estações reais do calendário (meses configuráveis em Ajustes).
