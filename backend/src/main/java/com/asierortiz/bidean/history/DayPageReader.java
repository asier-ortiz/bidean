package com.asierortiz.bidean.history;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedIncidencePage;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.batch.infrastructure.item.ExecutionContext;
import org.springframework.batch.infrastructure.item.ItemStreamReader;

/**
 * Reads every incident of a range of days, page by page. Its position (day, page and item) is saved
 * with every committed chunk, so an import that fails halfway, for instance because the API went
 * down, resumes where it stopped instead of from the first day.
 */
class DayPageReader implements ItemStreamReader<FeedIncidence> {

    static final String DAY = "history.day";
    static final String PAGE = "history.page";
    static final String ITEM = "history.item";

    private final IncidenceFeed feed;
    private final LocalDate to;
    private final Duration requestDelay;

    private LocalDate day;
    private int page = 1;
    private int item;
    private @Nullable List<FeedIncidence> buffer;
    private int totalPages = 1;

    DayPageReader(IncidenceFeed feed, LocalDate from, LocalDate to, Duration requestDelay) {
        this.feed = feed;
        this.day = from;
        this.to = to;
        this.requestDelay = requestDelay;
    }

    @Override
    public void open(ExecutionContext context) {
        if (context.containsKey(DAY)) {
            day = LocalDate.parse(context.getString(DAY));
            page = context.getInt(PAGE);
            item = context.getInt(ITEM);
        }
    }

    @Override
    public void update(ExecutionContext context) {
        context.putString(DAY, day.toString());
        context.putInt(PAGE, page);
        context.putInt(ITEM, item);
    }

    @Override
    public @Nullable FeedIncidence read() throws InterruptedException {
        while (!day.isAfter(to)) {
            if (buffer == null) {
                FeedIncidencePage result = feed.page(day, page);
                buffer = result.incidences();
                totalPages = result.totalPages();
                if (!requestDelay.isZero()) {
                    Thread.sleep(requestDelay);
                }
            }
            if (item < buffer.size()) {
                FeedIncidence next = buffer.get(item++);
                if (item == buffer.size()) {
                    // Past the page's last item: the saved position is the next page, not this one again.
                    nextPage();
                }
                return next;
            }
            nextPage();
        }
        return null;
    }

    private void nextPage() {
        buffer = null;
        item = 0;
        if (page < totalPages) {
            page++;
        } else {
            day = day.plusDays(1);
            page = 1;
        }
    }
}
