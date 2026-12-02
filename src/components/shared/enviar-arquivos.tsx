"use client";

import { compactarSePreciso } from "./compactar-imagem";
import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import * as tus from "tus-js-client";

import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import { Button } from "@/components/ui/button";
import {
  atributoAccept,
  conferirArquivo,
  pesoLegivel,
  type FamiliaDeArquivo,
} from "@/lib/dominio/arquivos";
import { SUPABASE_ANON_KEY, SUPABASE_STORAGE_URL } from "@/lib/env";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export type ArquivoEnviado = {
  /** O caminho no bucket — é isto que a tabela guarda. */
  url: string;
  nome: string;
  tamanho: number;
};

const PEDACO = 6 * 1024 * 1024;

function chaveSegura(caminho: string): string {
  return caminho
    .split("/")
    .map((parte) =>
      parte
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, ""),
    )
    .filter(Boolean)
    .join("/");
}

export function EnviarArquivos({
  bucket,
  caminho,
  familias,
  varios = false,
  rotulo,
  desabilitado = false,
  onPronto,
  variante = "outline",
  className,
  rotuloDoCampo,
  dica,
}: {
  bucket: string;
  caminho: (arquivo: File, indice: number) => string;
  /** O que esta tela aceita. A frase de recusa sai daqui. */
  familias: readonly FamiliaDeArquivo[];
  varios?: boolean;
  rotulo: string;
  desabilitado?: boolean;
  /** Chamado com o que subiu. É aqui que a tela grava a versão. */
  onPronto: (enviados: ArquivoEnviado[]) => void | Promise<void>;
  variante?: "outline" | "secondary" | "default";
  className?: string;
  /** O `aria-label` do `<input>`. Sem ele o campo não tem nome. */
  rotuloDoCampo: string;
  /** Uma linha abaixo do botão dizendo o que cabe. */
  dica?: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [subindo, setSubindo] = useState(false);
  const [feitos, setFeitos] = useState(0);
  const [total, setTotal] = useState(0);
  const [emFoco, setEmFoco] = useState<string | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);

  async function enviar(escolhidos: FileList | null) {
    if (!escolhidos || escolhidos.length === 0) return;
    // IMAGEM GRANDE É COMPACTADA ANTES DA CONFERÊNCIA, e só a que passa do
    // teto: a que já cabe sobe intacta.
    const arquivos = await Promise.all(
      Array.from(escolhidos).map(compactarSePreciso),
    );

    for (const arquivo of arquivos) {
      const veredito = conferirArquivo(arquivo, familias);
      if (!veredito.ok) {
        setRecusa(veredito.motivo);
        return;
      }
    }

    setRecusa(null);
    setSubindo(true);
    setFeitos(0);
    setTotal(arquivos.reduce((soma, a) => soma + a.size, 0));

    const supabase = criarClienteNavegador();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;

    if (!token) {
      setSubindo(false);
      setRecusa("Sua sessão expirou. Recarregue a página e entre de novo.");
      return;
    }

    const subidos: ArquivoEnviado[] = [];
    let jaContado = 0;

    try {
      for (const [indice, arquivo] of arquivos.entries()) {
        const destino = chaveSegura(caminho(arquivo, indice));
        setEmFoco(arquivo.name);

        try {
          await umArquivo({
            arquivo,
            bucket,
            destino,
            token,
            aoAndar: (bytes) => setFeitos(jaContado + bytes),
          });
        } catch (erro) {
          // O QUE JÁ SUBIU SAI DAQUI, antes de a pessoa ler a recusa. Sem
          // isto, o bucket acumula arquivo que nenhuma linha aponta — e o
          // único jeito de achá-los é abrir o painel do Supabase.
          if (subidos.length > 0) {
            await supabase.storage
              .from(bucket)
              .remove(subidos.map((s) => s.url));
          }
          setRecusa(
            `“${arquivo.name}” não subiu: ${mensagemDoErro(erro)}` +
              (subidos.length > 0
                ? ` Os ${subidos.length} anteriores foram descartados — a entrega vai inteira ou não vai.`
                : ""),
          );
          return;
        }

        jaContado += arquivo.size;
        setFeitos(jaContado);
        subidos.push({
          url: destino,
          nome: arquivo.name,
          tamanho: arquivo.size,
        });
      }

      await onPronto(subidos);
    } finally {
      setSubindo(false);
      setEmFoco(null);
      setFeitos(0);
      setTotal(0);
      if (campo.current) campo.current.value = "";
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <input
        ref={campo}
        type="file"
        aria-label={rotuloDoCampo}
        accept={atributoAccept(familias)}
        multiple={varios}
        className="sr-only"
        onChange={(e) => void enviar(e.target.files)}
      />

      <Button
        type="button"
        variant={variante}
        size="sm"
        disabled={desabilitado || subindo}
        onClick={() => campo.current?.click()}
      >
        {subindo ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <Upload aria-hidden className="size-4" />
        )}
        {subindo ? "Enviando…" : rotulo}
      </Button>

      {/* A BARRA SÓ EXISTE ENQUANTO SOBE. Uma barra em 0% parada embaixo do
          botão lê como upload travado — é o estado em repouso dizendo que
          algo está acontecendo. */}
      {subindo && total > 0 ? (
        <BarraDeProgresso
          valor={feitos}
          total={total}
          nome="Envio dos arquivos"
          rotulo={
            emFoco
              ? `${pesoLegivel(feitos)} de ${pesoLegivel(total)} · ${emFoco}`
              : `${pesoLegivel(feitos)} de ${pesoLegivel(total)}`
          }
        />
      ) : null}

      {recusa ? (
        <p className="text-warning text-xs" role="alert">
          {recusa}
        </p>
      ) : dica ? (
        <p className="text-text-muted text-xs">{dica}</p>
      ) : null}
    </div>
  );
}

function umArquivo({
  arquivo,
  bucket,
  destino,
  token,
  aoAndar,
}: {
  arquivo: File;
  bucket: string;
  destino: string;
  token: string;
  aoAndar: (bytes: number) => void;
}): Promise<void> {
  return new Promise((resolver, recusar) => {
    const upload = new tus.Upload(arquivo, {
      endpoint: `${SUPABASE_STORAGE_URL}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: {
        bucketName: bucket,
        objectName: destino,
        contentType: arquivo.type || "application/octet-stream",
        cacheControl: "3600",
      },
      // SEM `x-upsert`, de propósito: os três caminhos carregam carimbo de
      // tempo, então colisão aqui quer dizer que duas abas mandaram o mesmo
      // arquivo no mesmo milissegundo — e nesse caso recusar é melhor que
      // sobrescrever calado.
      chunkSize: PEDACO,
      onError: recusar,
      onProgress: (enviados) => aoAndar(enviados),
      onSuccess: () => resolver(),
    });

    void upload.findPreviousUploads().then((anteriores) => {
      if (anteriores.length > 0) upload.resumeFromPreviousUpload(anteriores[0]);
      upload.start();
    });
  });
}

function mensagemDoErro(erro: unknown): string {
  if (erro instanceof tus.DetailedError) {
    const corpo = erro.originalResponse?.getBody();
    if (corpo) {
      try {
        const json = JSON.parse(corpo) as { message?: string; error?: string };
        const frase = json.message ?? json.error;
        if (frase) return frase;
      } catch {
        // Corpo que não é JSON vai cru, que é melhor que a frase redonda.
        return corpo.slice(0, 200);
      }
    }
  }
  if (erro instanceof Error) return erro.message;
  return String(erro);
}
