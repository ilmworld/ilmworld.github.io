# Mr. Pasto

Gestão de bovinos a pasto: lotes, pesagens, pastos, cocho e economia do ciclo. Endereço: **https://mr-pasto.github.io**

```
Celular / computador ──► App (calcula no aparelho) ──► Banco (Firebase) ──► todos os usuários da fazenda
```

O Mr. Pasto é **independente do Mr. Control e do Mr. Report**: outro endereço, outro banco (Firebase em vez de Supabase)
e outro cadastro de pessoas.

| Pasta / arquivo | O que tem |
|---|---|
| `src/` | o app (React + TypeScript) |
| `src/domain/` | cálculos zootécnicos e econômicos, com testes automáticos |
| `public/config.js` | configuração **pública** do Firebase |
| `public/sw.js` | funcionamento sem internet (só arquivos do app) |
| `.github/workflows/publicar-app.yml` | roda os testes, gera o app e publica no GitHub Pages a cada alteração |

Nenhum dado de fazenda e nenhuma senha ficam neste repositório.

---

## Instalação (uma vez)

### 1. Endereço do app (GitHub Pages)
1. No GitHub, crie a organização **`mr-pasto`** (Free) e, dentro dela, o repositório público **`mr-pasto.github.io`**.
2. Envie o conteúdo desta pasta para o repositório (branch `main`).
3. No repositório: **Settings → Pages → Source: GitHub Actions**.
4. Em 1 a 2 minutos, abra **https://mr-pasto.github.io**. Sem banco configurado, o app abre em **modo local**
   (os dados ficam só no aparelho; use Ajustes → Exportar backup).

### 2. Banco de dados (Firebase): projeto próprio do Mr. Pasto
5. Em **console.firebase.google.com**, crie o projeto `mr-pasto` (plano Spark, gratuito, sem cartão).
6. **Firestore Database → Criar banco de dados**, região `southamerica-east1` (São Paulo), modo produção.
7. **Authentication → Método de login → E-mail/senha → Ativar.**
8. **Configurações do projeto → Seus apps → Web (`</>`)**: registre o app e copie o bloco `firebaseConfig`.
9. **Authentication → Configurações → Domínios autorizados**: adicione `mr-pasto.github.io`.

### 3. Ligar o app ao banco
10. No GitHub, abra `public/config.js` → lápis → cole `apiKey`, `authDomain`, `projectId` e `appId` → **Commit changes**.
    Esses valores podem ficar visíveis: quem protege os dados são as regras de segurança do Firestore.

---

## Desenvolvimento

```bash
npm install
npm run dev     # abre o app no computador
npm test        # testes dos cálculos
npm run build   # gera o app em dist/
```

### Cálculos principais
| Indicador | Como é calculado |
|---|---|
| GMD real | Regressão linear sobre entrada + todas as pesagens |
| Peso hoje | Última pesagem + GMD × dias desde ela |
| Dias de capim | (massa estimada − resíduo) ÷ queda diária; queda = consumo ÷ eficiência ÷ área − acúmulo |
| Lotação de equilíbrio | acúmulo × eficiência ÷ consumo de 1 UA |
| Consumo de cocho | kg do abastecimento ÷ cabeças-dia até o próximo abastecimento |
| Custo da @ produzida | (suplemento realizado + futuro + custo fixo) ÷ @ produzidas |

### Regras de modelagem
- Cada fato é gravado uma vez: onde o lote está vive só nas movimentações (início/fim).
- Valores derivados (peso atual, GMD, lotação, consumo) são calculados, nunca salvos.
- Pesagem nunca sobrescreve o lote; exclusões apagam em cascata os registros ligados.
