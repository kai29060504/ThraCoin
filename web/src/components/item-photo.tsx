import Image from "next/image";

// Simple drawings for items without a photo.
const DRAWINGS: Record<string, string> = {
  Medicine: "M7 17 17 7a4 4 0 0 1 6 6L13 23a4 4 0 0 1-6-6Zm5-5 6 6",
  Equipment: "M8 5v6a5 5 0 0 0 10 0V5M13 16v3a5 5 0 0 0 10 0v-2M23 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  Hygiene: "M15 4s-7 8-7 13a7 7 0 0 0 14 0c0-5-7-13-7-13Z",
  Other: "M5 10l10-5 10 5v11l-10 5-10-5V10Zm0 0 10 5 10-5M15 15v11",
};

export function ItemPhoto({
  item,
}: {
  item: { id: number; name: string; category: string; photo: number };
}) {
  if (item.photo > 0) {
    return (
      <Image
        src={`/items/${item.id}/${item.photo}`}
        alt={item.name}
        width={400}
        height={300}
        unoptimized
        className="aspect-video w-full bg-white object-contain transition duration-300 group-hover:scale-105"
      />
    );
  }
  return (
    <div className="grid aspect-video w-full place-items-center bg-blood-50 text-blood-700">
      <svg viewBox="0 0 30 30" className="size-16 transition duration-300 group-hover:scale-110" fill="none" stroke="currentColor" aria-hidden="true">
        <path d={DRAWINGS[item.category] ?? DRAWINGS.Other} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
