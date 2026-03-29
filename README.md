# Video Transcription

Projeto estatico para carregar um video por link e abrir uma transcricao experimental em tempo real usando apenas `HTML`, `Tailwind CDN`, `Alpine CDN` e `JavaScript`.

## O que este projeto faz

- aceita links diretos de video `.mp4`, `.webm`, `.ogg` e `.ogv`
- aceita links do YouTube com player incorporado
- abre um drawer lateral quando a reproducao comeca
- tenta capturar fala com a `Web Speech API`
- permite salvar o texto consolidado em `transcrição.txt`

## Requisitos

- Google Chrome ou Microsoft Edge desktop
- conexao com internet para carregar Tailwind, Alpine, fontes e, quando necessario, a API do YouTube
- permissao de voz liberada no navegador, quando solicitada

## Limitacoes importantes

- a `Web Speech API` neste projeto funciona em modo experimental e melhor esforco
- o navegador nao oferece uma pipeline confiavel para transcrever diretamente o audio interno do player apenas com frontend puro
- o resultado depende de permissao, suporte do navegador e da forma como o sistema expoe o audio
- links diretos sem extensao de arquivo reconhecivel nao entram no fluxo desta versao

## Como executar

1. Entre na pasta do projeto:

```bash
cd /mnt/c/projetos/video-transcription
```

2. Suba um servidor estatico simples:

```bash
python3 -m http.server 8000
```

3. Abra no navegador:

```text
http://localhost:8000
```

## Como usar

1. Cole um link de video direto ou do YouTube no campo central.
2. Clique em `Abrir video`.
3. Dê play no player.
4. Quando a reproducao iniciar, o drawer da direita sera exibido com o status da captura.
5. Quando houver texto consolidado, clique em `Salvar transcricao.txt`.

## Observacao

Evite abrir o projeto usando `file://`. Rode sempre por um servidor estatico local para reduzir problemas com carregamento de scripts externos e comportamento do player.
