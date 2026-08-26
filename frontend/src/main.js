import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './styles/original_style.css';
import './styles/paper_trading.css';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.mount('#app');
