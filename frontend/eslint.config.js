/**
 * DATETIME: 04-04-2026 16:50
 * PATH: frontend/eslint.config.js
 * VERSION: 2.0.0
 * DESCRIPTION: Cấu hình ESLint hiện đại cho Vite + React.
 * CHỨC NĂNG: Tích hợp Prettier để tự động sửa lỗi khoảng trắng (? .) ngay khi Save.
 */

import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettierPlugin from 'eslint-plugin-prettier';
import prettierConfig from 'eslint-config-prettier';

export default [
  // 1. Loại bỏ các thư mục không cần kiểm tra
  { ignores: ['dist', 'node_modules', '.vscode'] },

  // 2. Cấu hình chính cho các tệp Javascript/React
  {
    files: ['**/*.{js,jsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      prettier: prettierPlugin,
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.es2021,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      // --- QUY TẮC CƠ BẢN (Recommended) ---
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,

      // --- QUY TẮC PHÁT TRIỂN (Vite/React Refresh) ---
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],

      // --- ĐỒNG BỘ QUY TẮC CHUYÊN NGHIỆP (Từ Backend) ---
      'prettier/prettier': 'error', // Bắt lỗi format thành lỗi ESLint
      'no-unused-vars': ['warn', { varsIgnorePattern: '^[A-Z_]' }],
      'no-console': 'off',
      'eqeqeq': 'error',
      'curly': 'error',
      'no-undef': 'error',

      // Tắt các rule của React có thể gây phiền nhiễu khi "vừa học vừa làm"
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },

  // 3. Quy tắc của Prettier (Phải đặt cuối cùng để ghi đè các rule stylistic)
  prettierConfig,
];