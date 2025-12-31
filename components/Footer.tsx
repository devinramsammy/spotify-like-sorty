export function Footer() {
  return (
    <footer className="border-t border-border bg-background py-6 md:py-0">
      <div className="container flex flex-col items-center justify-between gap-4 md:h-16 md:flex-row px-4">
        <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
          Built by{" "}
          <a
            href="https://x.com/devindevdevin"
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-4"
          >
            @devindevdevin
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
