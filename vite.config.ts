import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    plugins: [
        tailwindcss(),   // MUST come before solidPlugin
        solidPlugin(),
    ],
    server: {
        port: 5173,
        strictPort: true,
    },
    build: {
        target: 'esnext',
    },
    // Required for Tauri: prevent Vite from obscuring Rust errors
    clearScreen: false,
    // Expose VITE_ and TAURI_ env vars to the frontend
    envPrefix: ['VITE_', 'TAURI_'],
});
