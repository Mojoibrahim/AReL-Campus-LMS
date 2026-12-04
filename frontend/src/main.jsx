import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import axios from 'axios'
import './index.css'
import App from './App.jsx'

// Global Axios configuration for Vercel -> Render communication
const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000'
).replace(/\/+$/, '')

axios.defaults.baseURL = API_URL

// Automatically rewrite any hardcoded localhost URLs to your Render URL in production
axios.interceptors.request.use((config) => {
  if (config.url?.startsWith('http://localhost:5000')) {
    config.url = config.url.replace('http://localhost:5000', API_URL)
  } else if (config.url?.startsWith('http://127.0.0.1:5000')) {
    config.url = config.url.replace('http://127.0.0.1:5000', API_URL)
  }
  return config
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)