import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { endOfGameIconUrl } from '../../data'

/** How long the big result covers the screen. A tap closes it early. */
const SHOW_MS = 2800

/**
 * Victory or Defeat, big and in the middle of the screen, when a multiplayer match ends (owner feedback
 * 2026-11-26). The emblem drops in with a spin, the title lands with a punch, and a glow pulses behind.
 * Defeat shakes. Rendered in a portal so the scaled result panel can't clip it.
 */
export function ResultBurst({ won }: { won: boolean }) {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const id = window.setTimeout(() => setShown(false), SHOW_MS)
    return () => window.clearTimeout(id)
  }, [])

  return createPortal(
    <AnimatePresence>
      {shown && (
        <motion.div
          role="status"
          aria-live="assertive"
          onClick={() => setShown(false)}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-black/70"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        >
          <motion.div
            aria-hidden
            className="pointer-events-none absolute size-[130vmin] rounded-full"
            style={{
              background: won
                ? 'radial-gradient(circle, rgb(200 170 110 / 0.6), transparent 60%)'
                : 'radial-gradient(circle, rgb(220 38 38 / 0.5), transparent 60%)',
            }}
            initial={{ scale: 0.2, opacity: 0 }}
            animate={{ scale: [0.2, 1.15, 1], opacity: [0, 1, 0.7] }}
            transition={{ duration: 1.3, ease: 'easeOut' }}
          />
          <motion.img
            src={endOfGameIconUrl(won ? 'victory' : 'defeat')}
            alt=""
            className={`relative size-44 drop-shadow-[0_0_30px_rgb(200_170_110/0.6)] sm:size-72 ${won ? '' : 'grayscale-[30%]'}`}
            initial={{ scale: 4, rotate: -35, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 160, damping: 11 }}
          />
          <motion.h2
            className={`relative font-display text-6xl font-black tracking-[0.2em] sm:text-9xl ${won ? 'text-gold' : 'text-red-400'}`}
            initial={{ scale: 2.5, opacity: 0 }}
            animate={won ? { scale: [2.5, 0.95, 1.05, 1], opacity: 1 } : { scale: [2.5, 0.95, 1], x: [0, -14, 14, -10, 10, 0], opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.7, ease: 'easeOut' }}
          >
            {won ? 'Victory' : 'Defeat'}
          </motion.h2>
          <motion.p
            className="relative mt-4 text-sm text-gold-light/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
          >
            Tap to continue
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
