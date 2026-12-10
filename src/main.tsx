import ReactDOM from 'react-dom/client'
import '@/assets/reset.scss'
import {RouterProvider} from "react-router-dom";
import router from "./router";
import 'virtual:uno.css'
import {Provider} from "react-redux";
import store from "@/store";
ReactDOM.createRoot(document.getElementById('root')!).render(
    <Provider store={store}>
        <RouterProvider router={router}>
        </RouterProvider>
    </Provider>
)
// Use contextBridge（仅在 Electron 环境下存在，浏览器直接打开时为 undefined）
if (window.ipcRenderer) {
    window.ipcRenderer.on('main-process-message', (_event, message) => {
        console.log(message)
    })
}