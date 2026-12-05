// F5: whether the editor's "Learn more" and "Open in the Guide" links show. The desktop has the
// Guide (and its router); the web editor has neither, so it turns them off.
import { createContext, useContext } from "react";

export const GuideLinksContext = createContext(true);

export const useGuideLinks = () => useContext(GuideLinksContext);
