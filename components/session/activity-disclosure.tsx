export function SessionActivityDisclosure({ showroom }: { showroom: string }) {
  return (
    <p className="border-t border-hairline px-4 py-3 text-caption leading-5 text-body sm:px-6">
      If browser storage is available, Vizora uses a browser identifier to recognize repeat opens. Activity from this selection may be shown to {showroom}.
    </p>
  );
}
