# Vue 3 + Vite + shadcn-vue

Greenfield starter: **Vue 3** (Composition API, `<script setup>`), **TypeScript**, **Vite**, **Tailwind CSS v4**, and **[shadcn-vue](https://www.shadcn-vue.com/)**.

**Package manager:** [pnpm](https://pnpm.io/) (used for this project).

---

## English

### Prerequisites

- Node.js 20+
- pnpm (`corepack enable` or `npm install -g pnpm`)

### Install

```bash
pnpm install
```

### Development

```bash
pnpm dev
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123). The home page uses shadcn-vue **Card** and **Button** with the default theme.

### Build

```bash
pnpm build
```

Preview the production build:

```bash
pnpm preview
```

### Add more components

```bash
pnpm dlx shadcn-vue@latest add <component>
```

Configuration lives in `components.json`. Path alias: `@/` → `src/`.

---

## 中文

### 环境要求

- Node.js 20+
- pnpm（`corepack enable` 或 `npm install -g pnpm`）

### 安装依赖

```bash
pnpm install
```

### 本地开发

```bash
pnpm dev
```

浏览器访问 [http://127.0.0.1:43123](http://127.0.0.1:43123)。首页展示了 shadcn-vue 的 **Card** 与 **Button**，并使用默认主题变量。

### 构建

```bash
pnpm build
```

预览生产构建：

```bash
pnpm preview
```

### 添加组件

```bash
pnpm dlx shadcn-vue@latest add <component>
```

项目配置见 `components.json`，路径别名 `@/` 指向 `src/`。
