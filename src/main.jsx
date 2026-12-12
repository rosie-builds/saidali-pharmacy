import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/el-messiri/400.css'
import '@fontsource/el-messiri/500.css'
import '@fontsource/el-messiri/600.css'
import '@fontsource/el-messiri/700.css'
import '@fontsource/noto-naskh-arabic/400.css'
import '@fontsource/noto-naskh-arabic/500.css'
import '@fontsource/noto-naskh-arabic/600.css'
import './styles.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(<App />)
