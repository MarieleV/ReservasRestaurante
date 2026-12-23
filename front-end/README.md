# Front-end do Restaurante Nobre

React, TypeScript, Vite e Tailwind CSS.

Para entrar, a API precisa estar rodando em `http://localhost:3000`: veja o [README principal](../README.md#api). O servidor de desenvolvimento repassa `/api` para ela.

```bash
npm install
npm run dev        # servidor de desenvolvimento em http://localhost:5173
npm test           # roda os testes
npm run check      # formatação, lint, testes e build, como no CI
npm run format     # corrige a formatação
npm run build      # verifica os tipos e gera a versão de produção em dist/
npm run preview    # serve a pasta dist/ localmente
```

## Autenticação

| Arquivo                             | O que faz                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/shared/api/http.ts`            | Chama a API e transforma as respostas de erro em mensagens para a tela                            |
| `src/modules/auth/AuthProvider.tsx` | Guarda quem está conectado. Ao abrir a página, pergunta à API (`/auth/me`) se a sessão continua   |
| `src/routes/RequireRole.tsx`        | Mostra cada área só para o papel dela. Sem sessão, leva ao login; com outro papel, à própria área |

O token fica num cookie HttpOnly, `SameSite=Strict`, que o navegador envia sozinho. O JavaScript da página nunca o vê, e nada da autenticação vai para o `localStorage`. Quando a API recusa a sessão, a interface volta ao login e explica que ela expirou.

As rotas protegidas são conforto de navegação. Quem protege os dados é a API, que confere o papel em cada pedido.

Os testes trocam o `fetch` por uma API falsa em memória (`src/test/fakeApi.ts`). Assim conferem o login, o F5, a sessão vencida e os papéis sem subir o back-end.
