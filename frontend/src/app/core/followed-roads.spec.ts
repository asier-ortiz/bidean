import { TestBed } from '@angular/core/testing';
import { FollowedRoads, MAX_FOLLOWED } from './followed-roads';

describe('FollowedRoads', () => {
  beforeEach(() => localStorage.clear());

  function create() {
    TestBed.configureTestingModule({});
    return TestBed.inject(FollowedRoads);
  }

  it('follows and unfollows roads, keeping them in this browser', () => {
    const roads = create();

    roads.follow('AP-68');
    roads.follow('BI-631');
    roads.follow('AP-68');
    roads.unfollow('BI-631');

    expect(roads.list()).toEqual(['AP-68']);
    expect(roads.isFollowed('AP-68')).toBe(true);
    expect(JSON.parse(localStorage.getItem('bidean.roads')!)).toEqual({
      version: 1,
      roads: ['AP-68'],
    });
  });

  it('keeps the schedule of the followed roads with them', () => {
    const roads = create();
    const alert = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };

    roads.follow('A-8');
    roads.setAlert(alert);

    expect(JSON.parse(localStorage.getItem('bidean.roads')!).alert).toEqual(alert);
  });

  it('refuses to follow one road more than the limit', () => {
    const roads = create();
    roads.list.set(Array.from({ length: MAX_FOLLOWED }, (_, i) => `BI-${100 + i}`));

    expect(roads.follow('AP-68')).toBe(false);
    expect(roads.isFollowed('AP-68')).toBe(false);
  });
});
