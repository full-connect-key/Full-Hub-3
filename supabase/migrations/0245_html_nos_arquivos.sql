-- 0245 - ARQUIVO HTML NAS ENTREGAS
--
-- Pedido do usuário (14/12/2026): subir .html nos envios de arquivo (entrega,
-- referência, peça de campanha). A tela já aceitava pela família `outro`; quem
-- recusava era a lista de tipos dos três buckets, que não tinha `text/html`.
update storage.buckets b
   set allowed_mime_types = b.allowed_mime_types || array['text/html']
 where b.id in ('task-arquivos', 'campanhas-arquivos', 'posts-artes')
   and b.allowed_mime_types is not null
   and not ('text/html' = any (b.allowed_mime_types));
