# Quick add

Hovering one of the four blue handles on a shape previews what clicking that handle will do.

## Connecting to an existing shape

The same rules apply to the top, right, bottom and left handles:

1. The target must be entirely on the side of the chosen handle. The gap between the two shapes must be more than 6 board pixels (the two 3 px end gaps) and at most 480, independent of zoom. Closer targets would give a reversed, zero-length or looping arrow, so quick add previews a new shape instead.
2. The target must overlap the band extending outward from that side. For the top and bottom handles, this band is the width of the source; for the left and right handles, it is the height of the source. Touching only the edge of the band does not count.
3. Shapes, icons, text, sticky notes and connectable wireframe components can be targets. Sections, frames, freehand drawings, connectors and mind map nodes are ignored as automatic targets.
4. The nearest target wins. If several are equally near, prefer the one on the handle's centre line, then the one whose centre is closest to that line, then the topmost one in the stacking order.
5. A target that the source already has a connector to is skipped. Connections from or to other elements do not prevent a connection. A connector pointing back from the target to the source is a separate direction, so a return arrow can still be added.
6. An already connected target blocks a farther target behind it when their overlap lies within the same band, or when the routed connector would pass through it. This avoids drawing a connector through the nearer shape.
7. The preview outlines the target and shows a normal elbow connector from the chosen handle to the facing side. The connector is straight when the shapes are aligned. Clicking creates that connector without changing the target or starting to edit its text. The source stays selected, and one undo removes the connection.
8. Dragging a handle toward the previewed target, or dropping it on that target, makes the same connection. Dropping on a different element connects to that element instead. Dragging away into empty canvas keeps the previous loose-connector behaviour.
9. With no eligible target, quick add creates a new shape as before, including placing a branch beside an already connected shape.
10. Option + arrow uses the same rules. Starting from a sticky note still creates another sticky note without a connector.

The saved Whimsical reference material does not specify the exact distance, overlap or duplicate-connection rules above; these are Whimsy's chosen defaults.
