package com.asierortiz.bidean.feeds.status;

import org.springframework.data.jpa.repository.JpaRepository;

interface FeedStatusRepository extends JpaRepository<FeedStatus, FeedName> {}
