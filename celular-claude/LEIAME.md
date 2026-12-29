# Celular Claude

Dá ao Claude Code acesso a um celular Android conectado ao seu computador, por cabo USB ou Wi-Fi. Também explica o caminho inverso: comandar pelo celular o Claude Code do computador.

O Claude Code precisa rodar **no computador ao qual o celular está conectado**. Uma sessão na nuvem não alcança o aparelho.

| Você pode pedir | O que acontece |
|:--|:--|
| "Veja a tela do meu celular" | Captura a tela e lê os botões e textos |
| "Abra o WhatsApp e escreva para a Ana que chego às 15h" | Navega e digita. Antes de enviar, pede a sua confirmação |
| "Copie as 5 últimas fotos da câmera para o computador" | Salva em `Celular-Claude`, na sua pasta de usuário |
| "Instale este APK, abra o app e me diga por que ele fecha" | Instala, abre e lê os registros de erro |

## Instalação no Windows

Você precisa do Claude Code e do [Node.js](https://nodejs.org) 22.2 ou superior.

**1. Instale o adb**, a ferramenta oficial do Google para falar com o Android, e abra um terminal novo:

```powershell
winget install --id Google.PlatformTools -e
```

**2. Prepare o celular.** Os nomes dos menus variam conforme a marca.

1. Em *Configurações > Sobre o telefone*, toque sete vezes em **Número da versão** (na Samsung, fica dentro de *Informações do software*).
2. Volte, abra **Opções do desenvolvedor** e ligue a **Depuração USB**.
3. Conecte o cabo e aceite **Permitir depuração USB** na tela do celular.

Se o Windows não reconhecer o aparelho, instale o [driver USB do fabricante](https://developer.android.com/studio/run/oem-usb).

**3. Registre no Claude Code**, dentro desta pasta:

```powershell
node instalar.mjs
```

O instalador confere cada requisito e mostra o que falta. Depois, abra uma sessão nova do Claude Code e peça: *veja a tela do meu celular*. Não mova a pasta depois de instalar, porque o registro aponta para ela.

### Usar sem cabo (Android 11 ou superior)

Com os dois aparelhos na mesma rede Wi-Fi de confiança, abra *Opções do desenvolvedor > Depuração por Wi-Fi > Parear com código* e use o endereço e o código que aparecerem:

```powershell
adb pair ENDERECO:PORTA
adb devices
```

O pareamento é feito uma vez. Se o celular não aparecer em `adb devices`, use `adb connect` com o endereço e a porta da tela principal da Depuração por Wi-Fi, que são diferentes dos usados no pareamento.

## Usar o Claude pelo celular

Isso já existe no Claude Code e se chama [Remote Control](https://code.claude.com/docs/en/remote-control). Requer plano Pro, Max, Ultra, Team ou Enterprise.

1. No computador, abra um terminal na pasta do projeto em que deseja trabalhar e execute `claude remote-control`. Não use a pasta `System32`.
2. No celular, abra o app Claude com a mesma conta e entre na aba **Code**. A sessão aparece na lista. Você também pode apertar a barra de espaço no terminal e ler o QR code.

O computador precisa ficar ligado, com o terminal aberto. Como o servidor do celular roda no computador, ele também funciona nessas sessões. Ao aprovar uma ação pelo próprio celular, o servidor traz de volta o app em que a ação ocorrerá.

## Deixar o Claude sempre ligado no Termux

Para quem roda o Claude Code no próprio celular, com Termux e Ubuntu (`proot-distro`). O script religa o Claude quando ele cai ou quando o celular reinicia.

Você precisa do app [Termux:Boot](https://f-droid.org/packages/com.termux.boot/), aberto uma vez, e do `tmux` e do `curl` dentro do Ubuntu. No Termux, na linha `~ $`:

```bash
bash termux/sempre-online.sh
```

| Comando | O que faz |
|:--|:--|
| `claude-on` | Liga o Claude, se preciso, e mostra a sessão |
| `claude-off` | Desliga até o próximo `claude-on` ou até o celular reiniciar |

O registro de quedas fica em `~/.claude-sempre/registro.log`. A cópia dos arquivos alterados fica em `~/.claude-sempre/copia-*`. O script mantém o processador do celular acordado, o que gasta mais bateria.

## Proteções

- **Confirmação obrigatória.** Enviar, pagar, excluir, permitir, instalar, pressionar Enter, mexer nas configurações e tocar em pontos sem identificação passam por uma ferramenta que pede a sua aprovação toda vez, mesmo nos modos automáticos do Claude Code.
- **Apps protegidos.** Bancos, carteiras, autenticadores, gerenciadores de senha, Gov.br e o próprio app do Claude não podem ser vistos nem controlados. A lista está em `regras.mjs`.
- **Senhas.** O conteúdo desses campos não aparece na lista de elementos, e o Claude não digita neles.
- **Arquivos.** O acesso se limita à memória compartilhada (`/sdcard`). Não há ferramenta para apagar, e nada é substituído.

### O que elas não garantem

- O que aparece na tela vai para o Claude, como qualquer conteúdo da conversa. Isso inclui mensagens de terceiros e notificações visíveis.
- Um banco aberto **pelo navegador** não é reconhecido como app protegido.
- A detecção de ações sensíveis usa o texto dos botões, em português e inglês. Um botão com nome incomum pode passar.
- As regras valem para este servidor. O Claude Code também tem um terminal, de onde o `adb` pode ser chamado sem elas. Para que ele sempre pergunte antes, acrescente ao arquivo `.claude/settings.json` da sua pasta de usuário:

  ```json
  { "permissions": { "ask": ["Bash(adb *)", "PowerShell(adb *)"] } }
  ```

- A depuração dá amplo acesso ao computador autorizado. Desligue-a quando não estiver usando. Para cancelar os acessos, use **Revogar autorizações de depuração USB** nas Opções do desenvolvedor.

## Ajustes opcionais

Variáveis de ambiente lidas pelo servidor:

| Variável | Para quê |
|:--|:--|
| `CELULAR_APPS_BLOQUEADOS` | Pacotes extras a proteger, separados por vírgula |
| `CELULAR_PASTA` | Pasta do computador que recebe os arquivos |
| `CELULAR_SERIAL` | Qual aparelho usar, se houver mais de um |
| `CELULAR_ADB` | Caminho do adb, se ele não for encontrado |

**Acentos.** O Android não aceita texto acentuado pelo adb. Para isso, instale o app auxiliar gratuito [ADBKeyboard](https://f-droid.org/packages/com.android.adbkeyboard/). O servidor o ativa só durante a digitação e depois devolve o seu teclado. Sem ele, o Claude avisa e não digita texto errado.

## Remover

```powershell
node instalar.mjs --remover
```

## Desenvolvimento

`node --test testes.mjs` verifica as regras sem precisar de celular.
