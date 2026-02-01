export function InterviewerInterface() {
  return (
    <div className="grid grid-cols-3 gap-6 h-[600px]">
      <div className="col-span-2 border rounded-lg p-4 space-y-4">
        <div className="font-medium text-lg">AI Interviewer</div>
        <div className="border rounded-lg p-4 h-[500px] overflow-y-auto">
          {/* Chat messages will go here */}
        </div>
      </div>
      <div className="border rounded-lg p-4">
        <div className="font-medium text-lg mb-4">Validated Skills</div>
        <div className="space-y-2">
          {/* Skill cards will be dynamically added here */}
        </div>
      </div>
    </div>
  )
}