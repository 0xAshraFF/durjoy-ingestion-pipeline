export default async function QuestionsPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold text-gray-100">Questions</h1>
      <p className="text-gray-500 mt-2">Coming soon — batch: {batchId}</p>
    </div>
  )
}
