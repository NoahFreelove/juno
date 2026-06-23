import { render } from 'solid-js/web';
import './index.css';
import { App } from './App';

// Set data-platform for Linux font-weight compensation (PITFALLS.md #17)
const platform = navigator.platform.toLowerCase();
if (platform.includes('linux')) {
    document.documentElement.setAttribute('data-platform', 'linux');
} else if (platform.includes('win')) {
    document.documentElement.setAttribute('data-platform', 'windows');
} else {
    document.documentElement.setAttribute('data-platform', 'macos');
}

const root = document.getElementById('root');
if (root) {
    render(() => <App />, root);
}
