package com.asierortiz.bidean.feeds.osm;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** What else OpenStreetMap's tags call a place, besides the name it goes by. */
final class OtherNames {

    /**
     * The tags that carry another name of a municipality, in Spanish or Basque or in neither: {@code
     * name:eu}, {@code alt_name:es}, {@code old_name}, and former names with their years ({@code
     * old_name:-2010}, {@code old_name:2003-2014}). Names in other languages are left out.
     */
    static final Pattern OF_A_MUNICIPALITY = Pattern.compile("name:(es|eu)|(alt|old)_name(:(es|eu|[0-9-]+))?");

    /**
     * The same for a place or a district of one, and what it is called for short or among its
     * neighbours ({@code short_name}, {@code loc_name}): Irala for Iralabarri, in Bilbao.
     */
    static final Pattern OF_A_PLACE = Pattern.compile("name:(es|eu)|(alt|old|loc|short)_name(:(es|eu|[0-9-]+))?");

    private OtherNames() {}

    /** OpenStreetMap spaces the slash of a bilingual name; the feeds do not. */
    static String unspaced(String name) {
        return name.replaceAll("\\s*/\\s*", "/");
    }

    /**
     * Every other name the tags give, several in one tag parted by semicolons, each once.
     *
     * @param name the name it goes by, written as the feeds write it: left out of the others
     * @param carrying which tags carry another name
     */
    static List<String> in(Map<String, String> tags, String name, Pattern carrying) {
        Set<String> names = new LinkedHashSet<>();
        tags.entrySet().stream()
                .filter(tag -> carrying.matcher(tag.getKey()).matches())
                .sorted(Map.Entry.comparingByKey())
                .flatMap(tag -> Arrays.stream(tag.getValue().split(";")))
                .map(other -> unspaced(other.strip()))
                .filter(other -> !other.isEmpty() && !other.equals(name))
                .forEach(names::add);
        return List.copyOf(names);
    }
}
