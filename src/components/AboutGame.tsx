/** Says in plain words what the game is, for new players and for search engines. */
export function AboutGame() {
  return (
    <section className="mt-10 w-full max-w-4xl text-sm leading-relaxed text-gold-light/70">
      <h2 className="font-display text-xl font-bold text-gold">What is Rift of Fortune?</h2>
      <p className="mt-2">
        Rift of Fortune is a free League of Legends fan game you play in your browser, with no account needed. Roll
        five random champions, place them on Summoner&apos;s Rift and hand out ten random items.
      </p>
      <h3 className="mt-4 font-display font-bold text-gold-light">How is a team ranked?</h3>
      <p className="mt-1">
        Champions score for playing their own role and for items that suit them. The team loses points for things like
        having no frontline or only one damage type. The result is a rank from Iron IV to Challenger, with notes on what
        went right and wrong.
      </p>
    </section>
  )
}
