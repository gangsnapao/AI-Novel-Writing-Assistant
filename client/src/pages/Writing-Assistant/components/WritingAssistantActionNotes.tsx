interface ActionNote {
  label: string;
  description: string;
}

interface WritingAssistantActionNotesProps {
  notes: ActionNote[];
}

export default function WritingAssistantActionNotes({ notes }: WritingAssistantActionNotesProps) {
  return (
    <div className="rounded-lg border border-dashed bg-muted/20 p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">按钮说明</div>
      <div className="mt-2 grid gap-2 md:grid-cols-2">
        {notes.map((note) => (
          <div key={note.label} className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{note.label}</span>
            <span>：{note.description}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
