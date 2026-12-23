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

## Dados da API

As reservas e os clientes vêm da API pelo [TanStack Query](https://tanstack.com/query), que guarda as respostas em memória e sabe quando pedir de novo.

| Arquivo                          | O que faz                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/shared/api/queryClient.ts`  | Não repete pedidos que a API recusou com 4xx, como sessão vencida ou dado inválido              |
| `src/modules/reservation/api.ts` | Reservas, vagas do dia e as alterações. Depois de cada alteração, as listas são pedidas de novo |
| `src/modules/admin/api.ts`       | Lista e exclusão de clientes                                                                    |

- O formulário de reserva só oferece os horários com vaga na data escolhida. Na edição, o horário atual continua na lista, porque a própria reserva ocupa a vaga dele.
- O livro de reservas abre no dia de hoje e pede a lista de novo a cada 30 segundos, para mostrar as reservas novas sem recarregar.
- Ao entrar, sair ou perder a sessão, o cache é apagado: a próxima conta não vê nada da anterior.
- As datas da API chegam em UTC e são mostradas no fuso do restaurante, `America/Sao_Paulo`.

## Testes

Os testes trocam o `fetch` por uma API falsa em memória (`src/test/fakeApi.ts`). Os dados ficam num servidor só, e cada navegador tem a própria sessão. Assim os testes conferem o login, o F5, a sessão vencida e os papéis, e também que uma reserva feita pelo cliente aparece para o administrador em outro navegador, sem subir o back-end.
