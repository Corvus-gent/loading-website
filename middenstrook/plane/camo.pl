% Each beacon occurs once. The second clause removes each choice from the pool.
pick(X, [X|Rest], Rest).
pick(X, [Y|Tail], [Y|Rest]) :- pick(X, Tail, Rest).

before(X, Y, [X|Tail]) :- present(Y, Tail).
before(X, Y, [_|Tail]) :- before(X, Y, Tail).
present(X, [X|_]).
present(X, [_|Tail]) :- present(X, Tail).
immediately_before(X, Y, [X,Y|_]).
immediately_before(X, Y, [_|Tail]) :- immediately_before(X, Y, Tail).

eclipse([A,B,C,D]) :-
    pick(A, [crow,moon,sun,cloud], R1),
    pick(B, R1, R2),
    pick(C, R2, [D]),
    A \= moon,
    D \= moon,
    immediately_before(sun, cloud, [A,B,C,D]),
    before(crow, moon, [A,B,C,D]).
