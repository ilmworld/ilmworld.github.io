// Mr. Pasto – endereço e chave PÚBLICA do banco (Supabase → Project Settings → API).
// É o mesmo projeto do Mr. Control: o Mr. Pasto usa o schema próprio "mrpasto" e não mexe nos dados dele.
// Use a chave "publishable" (sb_publishable_...) ou "anon". NUNCA coloque aqui a chave "secret"/"service_role".
// Estas duas informações podem ficar visíveis: o banco só aceita as funções com login.
// Com url/chave vazios, o app funciona em modo local (dados só no aparelho, sem login).
window.MRP_CFG = {
  url: "https://rwqferulhhugsfmxijss.supabase.co",
  chave: "sb_publishable__3Hm8nHcA9bQpnUAXTEc3w_JjXZ301T"
};
