export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-3xl items-center px-6 py-4">
          <p className="text-sm font-medium tracking-wide text-teal-800">
            AI 數學家教
          </p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-12">
        <section className="flex flex-col gap-4">
          <h1 className="text-4xl font-semibold tracking-tight text-stone-950">
            AI 數學家教
          </h1>
          <p className="max-w-2xl text-lg leading-8 text-stone-600">
            用提問陪你一步步想清楚數學題，而不是直接給出答案。
          </p>
        </section>
        <section
          aria-labelledby="workspace-heading"
          className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-8"
        >
          <h2
            id="workspace-heading"
            className="text-xl font-semibold text-stone-900"
          >
            學習工作區
          </h2>
          <p className="mt-3 max-w-2xl leading-7 text-stone-600">
            工作區尚未開放。之後會在這裡加入拍照匯入題目、手寫演算與逐步引導。
          </p>
        </section>
      </main>
    </div>
  );
}
