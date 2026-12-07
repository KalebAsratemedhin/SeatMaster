import type { CardScene } from "@/lib/invitationScene";
import { cn } from "@/lib/utils";

/** Fills its (positioned) parent with the card's backdrop: colour, photo and darkening. */
export function SceneBackdrop({ scene, className }: { scene: CardScene; className?: string }) {
  return (
    <div aria-hidden className={cn("absolute inset-0 overflow-hidden", className)} style={{ backgroundColor: scene.color }}>
      {scene.image && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scene.image} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-black" style={{ opacity: scene.dim }} />
        </>
      )}
    </div>
  );
}
