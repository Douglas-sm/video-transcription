let youtubeApiPromise = null;

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }

  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise((resolve, reject) => {
    const previousHandler = window.onYouTubeIframeAPIReady;
    const script = document.createElement("script");

    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      youtubeApiPromise = null;
      reject(new Error("youtube-api-load-failed"));
    };

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousHandler === "function") {
        previousHandler();
      }

      resolve(window.YT);
    };

    document.head.appendChild(script);
  });

  return youtubeApiPromise;
}

function videoTranscriptionApp() {
  return {
    videoUrl: "",
    videoSourceUrl: "",
    videoType: "",
    youtubeId: "",
    isLoaded: false,
    isPlaying: false,
    isDrawerOpen: false,
    transcriptText: "",
    interimText: "",
    recognitionStatus: "Cole um link e de play para iniciar a transcricao.",
    errorMessage: "",
    recognition: null,
    recognitionSupported: false,
    recognitionActive: false,
    shouldRestartRecognition: false,
    suppressRecognitionAbort: false,
    youtubePlayer: null,
    recognitionLanguage: "pt-BR",

    init() {
      this.recognitionSupported = Boolean(
        window.SpeechRecognition || window.webkitSpeechRecognition
      );
      this.recognitionLanguage = navigator.language || "pt-BR";
      this.recognitionStatus = this.recognitionSupported
        ? "Cole um link e de play para iniciar a transcricao."
        : "A Web Speech API nao esta disponivel neste navegador.";
    },

    async loadVideo(url) {
      const trimmedUrl = (url || "").trim();

      this.errorMessage = "";

      if (!trimmedUrl) {
        this.errorMessage = "Cole um link de video antes de continuar.";
        return;
      }

      const classification = this.classifyVideoUrl(trimmedUrl);

      if (!classification.valid) {
        this.resetPlayerState({ preserveUrl: true });
        this.errorMessage = classification.message;
        return;
      }

      this.resetPlayerState({ preserveUrl: true });

      this.videoType = classification.type;
      this.youtubeId = classification.youtubeId || "";
      this.videoSourceUrl = classification.sourceUrl || "";
      this.isLoaded = true;
      this.recognitionStatus =
        "Video carregado. A transcricao comeca quando a reproducao iniciar.";

      await new Promise((resolve) => this.$nextTick(resolve));

      if (this.videoType === "direct" && this.$refs.directVideo) {
        this.$refs.directVideo.load();
      }

      if (this.videoType === "youtube") {
        await this.mountYouTubePlayer();
      }
    },

    classifyVideoUrl(rawUrl) {
      let parsedUrl;

      try {
        parsedUrl = new URL(rawUrl);
      } catch (error) {
        return {
          valid: false,
          message:
            "URL invalida. Use um link direto (.mp4, .webm, .ogg) ou uma URL do YouTube.",
        };
      }

      const youtubeId = this.extractYoutubeId(parsedUrl);

      if (youtubeId) {
        return {
          valid: true,
          type: "youtube",
          youtubeId,
          sourceUrl: parsedUrl.toString(),
        };
      }

      const pathname = parsedUrl.pathname.toLowerCase();
      const allowedExtensions = [".mp4", ".webm", ".ogg", ".ogv"];

      if (allowedExtensions.some((extension) => pathname.endsWith(extension))) {
        return {
          valid: true,
          type: "direct",
          sourceUrl: parsedUrl.toString(),
        };
      }

      return {
        valid: false,
        message:
          "Formato nao suportado. Use um link .mp4, .webm, .ogg ou uma URL do YouTube.",
      };
    },

    extractYoutubeId(parsedUrl) {
      const host = parsedUrl.hostname.replace(/^www\./, "").toLowerCase();
      const segments = parsedUrl.pathname.split("/").filter(Boolean);

      if (host === "youtu.be") {
        return segments[0] || "";
      }

      if (
        host === "youtube.com" ||
        host === "m.youtube.com" ||
        host === "music.youtube.com" ||
        host === "youtube-nocookie.com"
      ) {
        if (parsedUrl.searchParams.get("v")) {
          return parsedUrl.searchParams.get("v");
        }

        if (["embed", "shorts", "live"].includes(segments[0]) && segments[1]) {
          return segments[1];
        }
      }

      return "";
    },

    async mountYouTubePlayer() {
      try {
        const YT = await loadYouTubeApi();

        await new Promise((resolve) => this.$nextTick(resolve));

        if (!this.$refs.youtubePlayer) {
          return;
        }

        this.destroyYouTubePlayer();

        this.youtubePlayer = new YT.Player(this.$refs.youtubePlayer, {
          videoId: this.youtubeId,
          playerVars: {
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              this.recognitionStatus =
                "Video carregado. A transcricao comeca quando a reproducao iniciar.";
            },
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.PLAYING) {
                this.handlePlaybackStart();
              }

              if (event.data === YT.PlayerState.PAUSED) {
                this.handlePlaybackStop("paused");
              }

              if (event.data === YT.PlayerState.ENDED) {
                this.handlePlaybackStop("ended");
              }
            },
            onError: () => {
              this.errorMessage =
                "O YouTube nao conseguiu carregar este video no player incorporado.";
              this.handlePlaybackStop("error");
            },
          },
        });
      } catch (error) {
        this.resetPlayerState({ preserveUrl: true });
        this.errorMessage =
          "Nao foi possivel carregar o player do YouTube agora. Tente novamente em instantes.";
      }
    },

    destroyYouTubePlayer() {
      if (this.youtubePlayer && typeof this.youtubePlayer.destroy === "function") {
        this.youtubePlayer.destroy();
      }

      this.youtubePlayer = null;
    },

    handlePlaybackStart() {
      this.isPlaying = true;
      this.isDrawerOpen = true;
      this.startRecognition();
    },

    handlePlaybackStop(reason = "paused") {
      this.isPlaying = false;

      const reasonMessage = {
        paused: "Reproducao pausada. A captura foi interrompida.",
        ended: "Video finalizado. A captura foi encerrada.",
        error: "O player interrompeu a captura por causa de um erro.",
      };

      this.stopRecognition(reasonMessage[reason] || "Captura interrompida.");
    },

    ensureRecognition() {
      if (this.recognition || !this.recognitionSupported) {
        return;
      }

      const RecognitionApi =
        window.SpeechRecognition || window.webkitSpeechRecognition;

      this.recognition = new RecognitionApi();
      this.recognition.lang = this.recognitionLanguage;
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 1;

      this.recognition.onstart = () => {
        this.recognitionActive = true;
        this.recognitionStatus =
          "Escutando em modo experimental o audio disponivel ao navegador.";
      };

      this.recognition.onresult = (event) => {
        const finalParts = [];
        const interimParts = [];

        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const transcript = result[0].transcript.trim();

          if (!transcript) {
            continue;
          }

          if (result.isFinal) {
            finalParts.push(transcript);
          } else {
            interimParts.push(transcript);
          }
        }

        if (finalParts.length > 0) {
          this.transcriptText = [this.transcriptText, finalParts.join(" ")]
            .filter(Boolean)
            .join("\n\n")
            .trim();
        }

        this.interimText = interimParts.join(" ").trim();
        this.recognitionStatus =
          this.transcriptText || this.interimText
            ? "Trechos capturados em tempo real."
            : "Escutando em modo experimental o audio disponivel ao navegador.";
      };

      this.recognition.onerror = (event) => {
        this.recognitionActive = false;
        this.interimText = "";

        if (event.error === "aborted" && this.suppressRecognitionAbort) {
          this.suppressRecognitionAbort = false;
          return;
        }

        if (["not-allowed", "service-not-allowed", "audio-capture"].includes(event.error)) {
          this.shouldRestartRecognition = false;
        }

        this.recognitionStatus = this.mapRecognitionError(event.error);
      };

      this.recognition.onend = () => {
        this.recognitionActive = false;
        this.suppressRecognitionAbort = false;

        if (!this.shouldRestartRecognition || !this.isPlaying) {
          return;
        }

        window.setTimeout(() => {
          if (this.shouldRestartRecognition && this.isPlaying) {
            this.startRecognition();
          }
        }, 350);
      };
    },

    startRecognition() {
      if (!this.recognitionSupported) {
        this.recognitionStatus = "A Web Speech API nao esta disponivel neste navegador.";
        return;
      }

      this.ensureRecognition();
      this.shouldRestartRecognition = true;

      if (this.recognitionActive) {
        this.recognitionStatus = "Trechos capturados em tempo real.";
        return;
      }

      this.recognitionStatus =
        "Solicitando acesso para iniciar a transcricao experimental.";

      try {
        this.recognition.start();
      } catch (error) {
        if (error && error.name === "InvalidStateError") {
          this.recognitionStatus = "A captura ja esta em andamento.";
          return;
        }

        this.shouldRestartRecognition = false;
        this.recognitionStatus = this.mapRecognitionException(error);
      }
    },

    stopRecognition(reason = "Captura encerrada.") {
      this.shouldRestartRecognition = false;
      this.interimText = "";
      this.recognitionStatus = reason;

      if (!this.recognition) {
        return;
      }

      try {
        this.recognition.stop();
      } catch (error) {
        this.recognitionActive = false;
      }
    },

    resetPlayerState({ preserveUrl = false } = {}) {
      this.shouldRestartRecognition = false;

      if (this.recognition) {
        try {
          this.suppressRecognitionAbort = true;
          this.recognition.abort();
        } catch (error) {
          this.recognitionActive = false;
          this.suppressRecognitionAbort = false;
        }
      }

      this.recognitionActive = false;
      this.destroyYouTubePlayer();

      this.videoType = "";
      this.youtubeId = "";
      this.videoSourceUrl = "";
      this.isLoaded = false;
      this.isPlaying = false;
      this.isDrawerOpen = false;
      this.transcriptText = "";
      this.interimText = "";
      this.errorMessage = "";
      this.recognitionStatus = this.recognitionSupported
        ? "Cole um link e de play para iniciar a transcricao."
        : "A Web Speech API nao esta disponivel neste navegador.";

      if (!preserveUrl) {
        this.videoUrl = "";
      }
    },

    fullTranscript() {
      return [this.transcriptText, this.interimText].filter(Boolean).join("\n\n");
    },

    hasTranscript() {
      return this.transcriptText.trim().length > 0;
    },

    saveTranscript() {
      const content = this.transcriptText.trim();

      if (!content) {
        return;
      }

      const blob = new Blob([content], {
        type: "text/plain;charset=utf-8",
      });
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = downloadUrl;
      anchor.download = "transcrição.txt";
      anchor.click();

      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
    },

    sourceLabel() {
      if (this.videoType === "youtube") {
        return "Fonte: YouTube";
      }

      if (this.videoType === "direct") {
        return "Fonte: video direto";
      }

      return "Fonte: aguardando";
    },

    mapRecognitionError(errorCode) {
      const errors = {
        "audio-capture":
          "Nenhuma fonte de audio foi liberada para a Web Speech API.",
        "network": "A transcricao encontrou um erro de rede e foi pausada.",
        "no-speech":
          "Nenhuma fala foi detectada agora. A API tentara continuar enquanto houver reproducao.",
        "not-allowed":
          "Permissao negada. Libere o acesso de voz no navegador para tentar novamente.",
        "service-not-allowed":
          "O navegador bloqueou o servico de reconhecimento de fala nesta pagina.",
        "aborted": "A captura foi interrompida.",
      };

      return errors[errorCode] || "A transcricao experimental encontrou um erro inesperado.";
    },

    mapRecognitionException(error) {
      if (!error || !error.name) {
        return "Nao foi possivel iniciar a transcricao experimental.";
      }

      const messages = {
        NotAllowedError:
          "O navegador exigiu permissao de voz antes de iniciar a transcricao.",
        InvalidStateError: "A captura ja esta em andamento.",
      };

      return messages[error.name] || "Nao foi possivel iniciar a transcricao experimental.";
    },
  };
}

window.videoTranscriptionApp = videoTranscriptionApp;
