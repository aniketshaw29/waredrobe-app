interface PlaceholderPageProps {
  title: string;
  subtitle: string;
}

export function PlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  return (
    <div className="animate-fade-in">
      <p className="eyebrow">Vestiaire</p>
      <h1 className="page-title mt-2">{title}</h1>
      <p className="page-subtitle">{subtitle}</p>
    </div>
  );
}
