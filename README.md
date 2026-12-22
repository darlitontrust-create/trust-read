# Trust Read

Leitor de PDF com notas, sentimentos, classificação e evolução de leituras.

## Publicar

1. **Firebase:** crie um projeto e registre um app da Web. Copie o `firebaseConfig` para `firebase-config.js`.
2. **Login:** em Authentication > Método de login, ative o Google. Em Configurações > Domínios autorizados, adicione `SEU-USUARIO.github.io`.
3. **Banco:** crie o Firestore em modo de produção. Na aba Regras, cole o conteúdo de `firestore.rules` e publique.
4. **GitHub:** envie todos os arquivos para a branch `main` e ative Settings > Pages > branch `main`, pasta raiz.
5. **Instalar:** abra o site no Chrome e escolha Instalar aplicativo. No iPhone, abra no Safari e use Compartilhar > Adicionar à Tela de Início.

## Trazer a estante da versão anterior

Na versão anterior, use Cópia de segurança > Salvar cópia. Aqui, use Cópia de segurança > Restaurar.

**Não envie PDFs, capas de livros nem o arquivo de cópia para este repositório.** Eles contêm o texto dos livros.

## Trocar o logo

O desenho está em `index.html`, no símbolo `id="logo"`. Troque também `icon-192.png`, `icon-512.png` e `icon-maskable.png`.

## Atualizar

Ao publicar uma versão nova, mude `trust-read-1` para `trust-read-2` em `sw.js`.
