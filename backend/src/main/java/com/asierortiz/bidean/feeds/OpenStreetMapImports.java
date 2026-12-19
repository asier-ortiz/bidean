package com.asierortiz.bidean.feeds;

/**
 * Where the imports from OpenStreetMap say how each went, to be shown with the feeds' health. The
 * other feeds record their own reads; here only the import can tell, since an answer can be read
 * whole and still not be kept: empty, or with too few municipalities to be all of them.
 */
public interface OpenStreetMapImports {

    /** What OpenStreetMap gave has replaced what there was. */
    void succeeded(Dataset which);

    /** OpenStreetMap could not be read. */
    void failed(Dataset which, Throwable error);

    /** OpenStreetMap answered, and what it gave was not kept. */
    void refused(Dataset which, String why);

    enum Dataset {
        ROADS,
        TOWNS
    }
}
