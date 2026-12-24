# React + TypeScript + Vite

## Desktop window (Electron)

From `frontend`, run `npm install` followed by `npm run desktop` with the NestJS backend running on port 3000. This builds the frontend and opens a local Electron window using the existing Vite preview proxy on port 4173. The window starts in borderless fullscreen, covering the Windows taskbar with no native title strip. The desktop-only header controls minimize, switch between fullscreen and a borderless maximized window that leaves the taskbar visible, and close with confirmation. The browser build remains unchanged. This is a local desktop launch command, not an installer or packaged release.

## Live retail API

Run the NestJS backend on port 3000 and start Vite with `npm run dev` from this directory. The Vite development and preview servers forward `/api` to the local backend. For a deployed build, serve the frontend and proxy `/api` to NestJS from the same origin.

Sign in with a provisioned employee account and the registered terminal UUID. Start a cash session from the dashboard, then open POS. Use an isolated database with an open accounting period, a retail price list, and stocked products when testing sales. The cashier can accept cash and manually confirmed card or mobile payments when a payment account has been configured. Find posted invoices and receipt details under Sales.

Screens with a local-data notice still use their local workflow. Avoid using those screens to enter transactions that should reach the ledger.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
