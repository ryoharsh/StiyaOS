import { useLocation } from 'react-router-dom'
import Router from './router'
import { MotionConfig, motion, useReducedMotion } from 'framer-motion'
import { useEffect } from 'react'
import { useStiyaSettings } from './store/useStiyaSettings'
import './motion.css'

function App() {
  const location = useLocation();
  const reducedMotion = useStiyaSettings(state => state.preferences.reducedMotion);
  const systemReducedMotion = useReducedMotion();
  const reduce = reducedMotion || Boolean(systemReducedMotion);

  useEffect(() => {
    document.documentElement.dataset.stiyaReducedMotion = String(reduce);
    return () => { delete document.documentElement.dataset.stiyaReducedMotion; };
  }, [reduce]);

  return <MotionConfig reducedMotion={reduce ? 'always' : 'never'} transition={{ duration: .22, ease: [.22, 1, .36, 1] }}>
    <motion.div key={location.pathname} className="stiya-screen" initial={{ opacity: reduce ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : .24 }}>
      <Router />
    </motion.div>
  </MotionConfig>
}

export default App
