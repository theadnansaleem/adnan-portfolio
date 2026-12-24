/** Questions and answers as an accordion, the first one open. */
export default function QuickAnswers({ faq }: { faq: string[][] }) {
  return (
    <div className="hx-qa hx-card">
      {faq.map(([question, answer], i) => (
        <details key={question} open={i === 0}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}
