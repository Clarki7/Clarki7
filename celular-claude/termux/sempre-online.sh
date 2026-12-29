#!/data/data/com.termux/files/usr/bin/bash
# Mantém o Claude Code ligado no Termux e o religa quando o celular reinicia.
# Execute no Termux, na linha "~ $", nunca dentro do Ubuntu:
#   bash sempre-online.sh
# Pode ser executado de novo: ele substitui a instalação anterior e guarda uma cópia do que mudou.
set -eu

USR=/data/data/com.termux/files/usr
BASE=$HOME/.claude-sempre
BOOT=$HOME/.termux/boot
erro() { echo "ERRO: $*" >&2; exit 1; }

[ -n "${PD_CONTAINER:-}" ] && erro "você está dentro do Ubuntu. Digite exit e execute de novo no ~ \$."
[ -x "$USR/bin/proot-distro" ] || erro "não encontrei o proot-distro. Execute isto no Termux."
echo "Conferindo o Ubuntu..."
proot-distro login ubuntu -- /usr/bin/test -x /root/.local/bin/claude </dev/null ||
  erro "não encontrei o Claude em /root/.local/bin dentro do Ubuntu."
for prog in tmux curl; do
  proot-distro login ubuntu -- /usr/bin/test -x "/usr/bin/$prog" </dev/null ||
    erro "falta o $prog no Ubuntu. Entre nele e execute: apt install -y $prog"
done

# Cópia do que será alterado. Fica fora de ~/.termux/boot, onde tudo é executado ao ligar.
COPIA=$BASE/copia-$(date +%Y%m%d-%H%M%S)
mkdir -p "$COPIA" "$BOOT"
for arq in "$HOME/.bashrc" "$BOOT/10-claude.sh"; do
  [ -f "$arq" ] && cp -p "$arq" "$COPIA/"
done

# Parte que roda no Termux: abre o Ubuntu e o reabre se o Android o encerrar.
cat > "$BASE/iniciar.sh" <<'EOF'
#!/data/data/com.termux/files/usr/bin/bash
BASE=$HOME/.claude-sempre
LOG=$BASE/registro.log
anota() { echo "$(date '+%d/%m %H:%M:%S') $*" >> "$LOG"; }

pid=$(cat "$BASE/pid" 2>/dev/null)
if [ -n "$pid" ] && [ "$pid" != "$$" ] && grep -aq claude-sempre/iniciar "/proc/$pid/cmdline" 2>/dev/null; then
  exit 0
fi
echo $$ > "$BASE/pid"
rm -f "$BASE/parado"
[ -f "$LOG" ] && tail -n 200 "$LOG" > "$LOG.novo" && mv "$LOG.novo" "$LOG"
anota "ligando"
termux-wake-lock

espera=10
while :; do
  inicio=$(date +%s)
  proot-distro login ubuntu -- /bin/bash "$BASE/ubuntu.sh" </dev/null >>"$LOG" 2>&1
  codigo=$?
  [ -e "$BASE/parado" ] && break
  if [ $(($(date +%s) - inicio)) -ge 60 ]; then
    espera=10
  elif [ $espera -lt 300 ]; then
    espera=$((espera * 2))
  fi
  anota "o Ubuntu fechou (código $codigo); reabrindo em ${espera}s"
  sleep $espera
done
anota "desligado a pedido"
rm -f "$BASE/pid"
termux-wake-unlock
EOF

# Parte que roda no Ubuntu. Sem argumento, cria a sessão do tmux e a vigia.
# Com "claude", mantém o Claude aberto dentro dela.
cat > "$BASE/ubuntu.sh" <<'EOF'
#!/bin/bash
BASE=$(cd "$(dirname "$0")" && pwd)
# O PATH precisa ser definido aqui: o .bashrc do Ubuntu para na primeira linha
# quando não há ninguém digitando, e o Claude não é encontrado ao ligar o celular.
export PATH=/root/.local/bin:$PATH LANG=${LANG:-C.UTF-8}
anota() { echo "$(date '+%d/%m %H:%M:%S') $*" >> "$BASE/registro.log"; }

if [ "${1:-}" != claude ]; then
  export TERM=xterm-256color
  tmux has-session -t =claude 2>/dev/null ||
    tmux new-session -d -s claude "/bin/bash $BASE/ubuntu.sh claude" || exit 1
  while tmux has-session -t =claude 2>/dev/null; do sleep 15; done
  exit 0
fi

falhas=0
while :; do
  echo "Aguardando a memória do celular e a internet..."
  for _ in $(seq 60); do
    [ -d /sdcard/Download/Claude ] &&
      curl -s -o /dev/null --max-time 10 https://api.anthropic.com && break
    sleep 5
  done
  cd /sdcard/Download/Claude || { anota "sem acesso a /sdcard/Download/Claude"; sleep 60; continue; }

  anota "abrindo o Claude"
  inicio=$(date +%s)
  # Depois de uma falha rápida, alterna para o contorno da falha do Bun sob o proot:
  # https://github.com/anthropics/claude-code/issues/117449
  if [ $((falhas % 2)) -eq 1 ]; then
    env -u ANDROID_ROOT claude --continue
  else
    claude --continue
  fi
  codigo=$?
  if [ $codigo -eq 0 ]; then
    anota "o Claude foi fechado por você"
    touch "$BASE/parado"
    exit 0
  fi
  if [ $(($(date +%s) - inicio)) -lt 60 ]; then falhas=$((falhas + 1)); else falhas=0; fi
  espera=$((falhas < 10 ? 5 + falhas * 5 : 300))
  anota "o Claude caiu (código $codigo); reabrindo em ${espera}s"
  echo "O Claude caiu (código $codigo). Reabrindo em ${espera}s..."
  sleep $espera
done
EOF

cat > "$BOOT/10-claude.sh" <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
# Executado pelo Termux:Boot quando o celular liga.
exec /data/data/com.termux/files/usr/bin/bash "$HOME/.claude-sempre/iniciar.sh"
EOF

cat > "$USR/bin/claude-on" <<'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# Liga o Claude, se preciso, e mostra a sessão.
setsid nohup bash "$HOME/.claude-sempre/iniciar.sh" </dev/null >/dev/null 2>&1 &
echo "Procurando a sessão do Claude..."
for _ in $(seq 20); do
  if proot-distro login ubuntu -- /usr/bin/tmux has-session -t =claude </dev/null 2>/dev/null; then
    exec proot-distro login ubuntu -- /usr/bin/env TERM=xterm-256color /usr/bin/tmux -u attach -t =claude
  fi
  sleep 2
done
echo "O Claude não abriu. Últimas linhas do registro:"
tail -n 15 "$HOME/.claude-sempre/registro.log"
exit 1
EOF

cat > "$USR/bin/claude-off" <<'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# Desliga o Claude até o próximo claude-on ou até o celular reiniciar.
touch "$HOME/.claude-sempre/parado"
proot-distro login ubuntu -- /usr/bin/tmux kill-session -t =claude </dev/null 2>/dev/null
echo "Claude desligado. Para ligar de novo, digite: claude-on"
EOF
chmod +x "$BASE/iniciar.sh" "$BASE/ubuntu.sh" "$BOOT/10-claude.sh" "$USR/bin/claude-on" "$USR/bin/claude-off"

# Remove do .bashrc só os atalhos antigos, que abririam uma segunda cópia da conversa.
RC=$HOME/.bashrc
if [ -f "$RC" ]; then
  sed -i -e "/^# --- Claude: reconectar a sessao/d" -e "/^alias claude-on=/d" \
    -e "/^alias voltar='proot-distro/d" -e '/^echo "Para entrar na sessao do Claude/d' "$RC"
fi
# Encerra o vigia da versão anterior do script, se estiver parado em segundo plano.
pkill -f 'exec tail -f /dev/null' 2>/dev/null || true

echo "Pronto. Cópia dos arquivos anteriores: $COPIA"
if [ "${1:-}" != --so-instalar ] && [ -t 0 ] && [ -t 1 ]; then
  exec "$USR/bin/claude-on"
fi
echo "Abra uma aba nova do Termux e digite: claude-on"
