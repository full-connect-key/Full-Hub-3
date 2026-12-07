-- 0205 - O INDICE DUPLICADO DE `subtasks.prazo` SAI.
--
-- O analisador de desempenho do Supabase apontou dois indices identicos
-- (`subtasks_prazo_idx` e `subtasks_prazo_idx2`): toda escrita em `subtasks`
-- mantinha os dois. Fica o primeiro. Parte da investigacao de lentidao
-- pedida pelo usuario.

drop index if exists public.subtasks_prazo_idx2;
