"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <main className="cw-auth"><h1>Une erreur est survenue</h1><p>L’espace entraîneur n’a pas pu charger cette page.</p>
    <button type="button" className="cw-button" onClick={reset}>Réessayer</button></main>;
}
