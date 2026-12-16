import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const savedTheme = localStorage.getItem('theme')
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
const useDarkTheme = savedTheme ? savedTheme === 'dark' : prefersDark

document.documentElement.classList.toggle('dark', useDarkTheme)

createRoot(document.getElementById('root')).render(

    <App />
  
)
