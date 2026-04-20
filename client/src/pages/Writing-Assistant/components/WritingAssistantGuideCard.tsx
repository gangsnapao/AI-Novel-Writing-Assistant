interface GuideItem {
  title: string;
  description: string;
}

interface WritingAssistantGuideCardProps {
  title: string;
  description?: string;
  items: GuideItem[];
}

export default function WritingAssistantGuideCard({
  title,
  description,
  items,
}: WritingAssistantGuideCardProps) {
  return (
    <div className="rounded-xl border bg-muted/20 p-4">
      <div className="text-sm font-semibold">{title}</div>
      {description ? <div className="mt-1 text-sm text-muted-foreground">{description}</div> : null}
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {items.map((item, index) => (
          <div key={`${item.title}-${index}`} className="rounded-lg border bg-background p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">第 {index + 1} 步</div>
            <div className="mt-1 text-sm font-medium">{item.title}</div>
            <div className="mt-2 text-sm text-muted-foreground">{item.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
