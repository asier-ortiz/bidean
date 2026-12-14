package com.asierortiz.bidean.shared;

/**
 * Which way along a road traffic is concerned, by its kilometre points. The live feed names a
 * destination instead ({@code BILBAO}, {@code Irun}, {@code AMBOS}), spelt as each operator likes;
 * what that means on each road is worked out from where the destination lies.
 */
public enum TravelDirection {
    /** Towards higher kilometre points. */
    INCREASING,
    /** Towards lower kilometre points. */
    DECREASING,
    /** Both ways. */
    BOTH,
    /** The feed names no destination, or one that cannot be placed: it may be either way. */
    UNKNOWN;

    /** Only the two single directions are opposites: both ways, or an unknown one, meets anything. */
    public boolean isOpposite(TravelDirection other) {
        return (this == INCREASING && other == DECREASING) || (this == DECREASING && other == INCREASING);
    }
}
