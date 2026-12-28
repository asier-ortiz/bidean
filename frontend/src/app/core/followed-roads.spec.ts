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

    expect(roads.list()).toEqual([{ road: 'AP-68' }]);
    expect(roads.isFollowed('AP-68')).toBe(true);
    expect(JSON.parse(localStorage.getItem('bidean.roads')!)).toEqual({
      version: 3,
      roads: [{ road: 'AP-68' }],
    });
  });

  it('keeps each road with the way it is followed in', () => {
    const roads = create();

    roads.follow('AP-68', 'DECREASING');
    roads.follow('A-8');
    roads.setWay('A-8', 'INCREASING');
    roads.setWay('AP-68', undefined);

    expect(roads.legs()).toEqual([
      { road: 'AP-68', from: null, to: null },
      { road: 'A-8', from: null, to: null, direction: 'INCREASING' },
    ]);
    expect(roads.wayOf('A-8')).toBe('INCREASING');
    expect(JSON.parse(localStorage.getItem('bidean.roads')!).roads).toEqual([
      { road: 'AP-68' },
      { road: 'A-8', way: 'INCREASING' },
    ]);
  });

  it('puts a road just unfollowed back where it was', () => {
    const roads = create();
    roads.follow('AP-68');
    roads.follow('A-8', 'INCREASING');
    roads.follow('N-1');
    roads.unfollow('A-8');

    expect(roads.restore({ road: 'A-8', way: 'INCREASING' }, 1)).toBe(true);
    expect(roads.list()).toEqual([
      { road: 'AP-68' },
      { road: 'A-8', way: 'INCREASING' },
      { road: 'N-1' },
    ]);
    // Already back: nothing changes.
    expect(roads.restore({ road: 'A-8' }, 0)).toBe(true);
    expect(roads.list()).toHaveLength(3);
  });

  it('reads the roads followed before ways existed as followed both ways', () => {
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({ version: 1, roads: ['ap68', 'A-8', 'oops', 'AP-68'] }),
    );
    const roads = create();

    roads['load']();

    expect(roads.list()).toEqual([{ road: 'AP-68' }, { road: 'A-8' }]);
    expect(roads.wayOf('AP-68')).toBeUndefined();
  });

  it('keeps the stretch a road is followed along, its lower kilometre first', () => {
    const roads = create();

    // As a drive towards Bilbao gives it: joined at kilometre 35.9, left at 29.7.
    roads.follow('AP-68', 'DECREASING', { from: 35.9, to: 29.7 });
    roads.follow('A-624');

    expect(roads.stretchOf('AP-68')).toEqual({ from: 29.7, to: 35.9 });
    expect(roads.stretchOf('A-624')).toBeUndefined();
    expect(roads.legs()).toEqual([
      { road: 'AP-68', from: 29.7, to: 35.9, direction: 'DECREASING' },
      { road: 'A-624', from: null, to: null },
    ]);
    expect(JSON.parse(localStorage.getItem('bidean.roads')!).roads).toEqual([
      { road: 'AP-68', way: 'DECREASING', from: 29.7, to: 35.9 },
      { road: 'A-624' },
    ]);

    // The other way along the same stretch, and then the whole road in that way.
    roads.setWay('AP-68', 'INCREASING');
    expect(roads.list()[0]).toEqual({ road: 'AP-68', way: 'INCREASING', from: 29.7, to: 35.9 });
    roads.setWhole('AP-68');
    expect(roads.list()[0]).toEqual({ road: 'AP-68', way: 'INCREASING' });
    expect(roads.stretchOf('AP-68')).toBeUndefined();
  });

  it('follows the roads of a drive at once, leaving those already followed as they are', () => {
    const roads = create();
    roads.follow('AP-68');

    const added = roads.followAll([
      { road: 'N-622', way: 'INCREASING', from: 3.7, to: 23.6 },
      { road: 'AP-68', way: 'DECREASING', from: 29.7, to: 35.9 },
      { road: 'A-624' },
    ]);

    expect(added).toEqual(['N-622', 'A-624']);
    expect(roads.list()).toEqual([
      { road: 'AP-68' },
      { road: 'N-622', way: 'INCREASING', from: 3.7, to: 23.6 },
      { road: 'A-624' },
    ]);
    // Nothing to add: nothing is written.
    expect(roads.followAll([{ road: 'A-624' }])).toEqual([]);
  });

  it('follows as many roads of a drive as the limit leaves room for', () => {
    const roads = create();
    roads.list.set(Array.from({ length: MAX_FOLLOWED - 1 }, (_, i) => ({ road: `BI-${100 + i}` })));

    expect(roads.followAll([{ road: 'N-622' }, { road: 'A-624' }])).toEqual(['N-622']);
    expect(roads.list()).toHaveLength(MAX_FOLLOWED);
  });

  it('reads the roads followed before stretches existed as followed whole', () => {
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({
        version: 2,
        roads: [{ road: 'AP-68', way: 'DECREASING' }, { road: 'A-8' }],
      }),
    );
    const roads = create();

    roads['load']();

    expect(roads.list()).toEqual([{ road: 'AP-68', way: 'DECREASING' }, { road: 'A-8' }]);
    expect(roads.stretchOf('AP-68')).toBeUndefined();
  });

  it('reads a stored stretch that is none as the whole road', () => {
    localStorage.setItem(
      'bidean.roads',
      JSON.stringify({
        version: 3,
        roads: [
          { road: 'AP-68', from: 29.7, to: 35.9 },
          { road: 'A-8', from: 12 },
          { road: 'N-1', from: -3, to: 5000 },
          { road: 'A-1', from: '12', to: '20' },
        ],
      }),
    );
    const roads = create();

    roads['load']();

    expect(roads.list()).toEqual([
      { road: 'AP-68', from: 29.7, to: 35.9 },
      { road: 'A-8' },
      { road: 'N-1' },
      { road: 'A-1' },
    ]);
  });

  it('keeps the schedule of the followed roads with them', () => {
    const roads = create();
    const alert = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };

    roads.follow('A-8');
    roads.setAlert(alert);

    expect(JSON.parse(localStorage.getItem('bidean.roads')!).alert).toEqual(alert);
  });

  it('keeps the hours of the way back with the schedule, and reads one that has none', () => {
    const roads = create();
    const mornings = { days: [1, 2, 3, 4, 5], from: '07:00', to: '09:30', cleared: true };
    const back = { from: '17:00', to: '19:30', reversed: true };
    roads.follow('A-8');

    roads.setAlert({ ...mornings, back });
    roads['load']();
    expect(roads.alert()).toEqual({ ...mornings, back });

    // As every schedule was stored before the way back existed.
    roads.setAlert(mornings);
    roads['load']();
    expect(roads.alert()).toEqual(mornings);
  });

  it('refuses to follow one road more than the limit', () => {
    const roads = create();
    roads.list.set(Array.from({ length: MAX_FOLLOWED }, (_, i) => ({ road: `BI-${100 + i}` })));

    expect(roads.follow('AP-68')).toBe(false);
    expect(roads.isFollowed('AP-68')).toBe(false);
  });
});
