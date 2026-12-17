# FormsUi

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.24.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files. In development, API calls use `/api`; `ng serve` forwards that prefix to `http://127.0.0.1:8080` and removes it before sending the request. Start the API on port 8080 and restart `ng serve` after changing `proxy.conf.json`. To use a separate API host outside this proxy, set the `content` of the `meta[name="forms-api-base-url"]` element in `src/index.html` (for example, `https://api.example.com`) or inject that meta value in the deployment HTML.

The homepage (`/`) links to collection creation, the public option catalog, **Minhas Coletas** and **Convites recebidos**. The two account lists offer **Entrar com Google** and check the session before showing records. Sign-in returns to the list you started from; if it doesn't complete, try again from that list.

To prepare a collection, open `http://localhost:4200/coletas/nova` and choose **Entrar com Google**. The API handles sign-in and sends the browser back to `/coletas/nova`; a cancelled or unsuccessful sign-in returns with `?entrada=nao-concluida` so you can try again. No Forms registration is needed. The editor opens only after `GET /api/sessao` confirms the session. Session and creation requests always use `/api` on the same origin as the UI, regardless of the API host override.

Use **Criar Coleta** once the definition is valid. Editing is paused while the creation request is pending; if creation is not confirmed, you can continue editing the same draft. If the session expires during submission (`401`), sign in in the new tab, then return to the original tab and choose **Retomar edição**. The draft stays in memory in the original tab; no request is resent automatically. The next explicit submission uses the active Forms account.

After confirmation, save the private link: it cannot be recovered and is not an invitation. Use **Sair da conta do Forms** to end the Forms session. Copy any visible private link before confirming sign-out, which clears this tab's draft and confirmation but does not invalidate the link. If sign-out is not confirmed, verify the session before continuing.

To manage a collection you created while signed in, open **Minhas Coletas** and choose **Administrar**. Save recipients, the participation deadline and the modality separately while the collection is in preparation. Saving one does not discard unsaved changes to the others. After saving all changes, choose **Enviar convites** explicitly; saving never sends invitations. Once the attempt starts, recipients are read-only and invitations cannot be resent. Mail server acceptance does not guarantee inbox delivery. From the same account page you can close an open collection and manage result consultation access when available, without retrieving private links or viewing results. The private distribution link (`/coletas/{coletaId}/distribuicao#…`) still works without signing in.

**Minhas Coletas** also shows each collection's current participation state. Select **Consultar configuração** for a collection that is **Em preparação** or **Aberta** to review its forms, questions, deadline and registered recipients without editing or viewing results. For a closed collection, choose **Consultar resultados** instead. Identified collections show individual submissions and distributions; the email shown is the invitation address, not proof of who responded. Anonymous collections show only published distributions and indicate when a distribution is protected. **Administrar** remains available in the list for all states. If the session expires in either detail view, signing in returns to **Minhas Coletas**, not to the previous detail.

Open **Convites recebidos** using the verified Google Gmail address to which the invitation was sent. Only invitations eligible under the API's confirmed mail-server acceptance rule appear. If you need to switch accounts, sign out from **Nova Coleta**, then sign in from **Convites recebidos** with the matching Gmail address. Opening an eligible invitation from the list shares the draft, progress and final responses with the original invitation link. **Salvar rascunho** does not submit the form; **Enviar formulário** does. Saved drafts remain readable after closure, but can no longer be changed or submitted.

To browse or register reusable option types without signing in, open `/tipos-de-opcoes`. Wait for registration to finish before leaving the page, and save the private link shown after confirmation: public pages never show it again. Open that link to save a new version. Existing questions keep the options they were linked to.

### Checking the sign-in integration

Serve the UI and `/api` from the same public origin, stripping the `/api` prefix before forwarding to Quarkus, as the development proxy does. Configure that origin in the API (`FORMS_SESSAO_ORIGEM`) and register the public callback (`<UI origin>/api/sessao/retorno`) for the environment's Google OAuth client. Use HTTPS for deployed environments. Google credentials belong only in the API environment, not in the UI or the public HTML.

With both development servers running, check `http://127.0.0.1:8080/q/openapi` for the API contract and `http://localhost:4200/api/sessao` for the same-origin proxy response (`{"autenticada":false}` without a session). An unsuccessful sign-in returns to the UI, not to an API page. Use a configured QA OAuth client to test real sign-in; the UI tests simulate the API responses. The two account lists and their detail pages use same-origin session requests; they never fall back to private link credentials. A confirmed sign-in return or sign-out in another tab clears these views and reloads them using the active session. The sign-in action records a short-lived, tab-local attempt before redirecting to the existing API login. Only a matching return with a confirmed session notifies other tabs; opening or reloading an authenticated page does not interrupt their edits. Invitation links, private distribution links and the public option catalog do not require a Forms session.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
