% Millisecond timing from the approved Harbour scene.
track(plane, 50000, [[0, 30000]]).
track(lasers, 40000, [[0, 6000]]).
track(neon, 9000, [[8300, 8420], [8520, 8580]]).
fade(lasers, 900).

% Windows on the same track must be ordered, disjoint and inside its loop.
windows([], _, _).
windows([[Start, End] | Rest], Previous, Period) :-
    Start >= Previous,
    End > Start,
    End =< Period,
    windows(Rest, End, Period).

valid_track(Name, Period, Windows) :-
    track(Name, Period, Windows),
    windows(Windows, 0, Period).

motion(PlanePeriod, PlaneEnd, LaserPeriod, LaserEnd, Fade, NeonPeriod, On1, Off1, On2, Off2) :-
    valid_track(plane, PlanePeriod, [[0, PlaneEnd]]),
    valid_track(lasers, LaserPeriod, [[0, LaserEnd]]),
    valid_track(neon, NeonPeriod, [[On1, Off1], [On2, Off2]]),
    fade(lasers, Fade),
    Fade > 0,
    Fade * 2 =< LaserEnd.
