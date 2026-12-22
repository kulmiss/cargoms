import { CodeForm, Head } from "../../parts";

// The yellow top with the code box. It is on the search page and on the result page.
export function TrackSearch({ code = "", autoFocus = false }: { code?: string; autoFocus?: boolean }) {
  // On the result page the name of the step is the main title.
  const Title = code ? "p" : "h1";
  return (
    <section className="band sun head code2">
      <div>
        <Title className="h1">Track your box</Title>
        <p className="lead">The code is on your receipt and in our message.</p>
        <CodeForm id="track-code" code={code} autoFocus={autoFocus} />
      </div>
    </section>
  );
}

// Shown when the owner turned tracking off in settings.
export function TrackingOff() {
  return <Head title="Tracking is not open now" text="Please call your branch to ask about your item." />;
}
