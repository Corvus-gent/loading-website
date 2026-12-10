% Crow Wire v1. All atoms are public protocol labels, never arbitrary user text.
:- use_module(library(http/json)).
:- use_module(library(pairs)).
:- use_module(library(apply)).
:- use_module(library(dif)).

msg(0, lossless, [json]).
msg(12, done, [task, project, platform]).
msg(41, merged_green, []).
msg(42, checks, [pr, ci]).
msg(9, next, [task, project]).
msg(7, risk, [level]).
code_phrase(41, 'pull request merged, CI green').
default(risk, none).

project(w, 'Whitney').
project(h, 'Harrie').
platform(u, 'Ubuntu').
platform(d, 'Debian').
pr('1', merged).
pr('0', pending).
ci('1', green).
ci('0', red).
ci('2', pending).
risk('1', blocked).
risk('2', review).

task(Token, Number) :-
    ( ground(Token) ->
        catch(atom_number(Token, Number), _, fail),
        integer(Number),
        atom_number(Canonical, Number),
        Token == Canonical
    ; integer(Number), atom_number(Token, Number)
    ),
    between(1, 999, Number).

row(done(Task, Project, Platform), ['12', T, P, O]) :-
    task(T, Task), project(P, Project), platform(O, Platform).
row(checks(merged, green), ['41']).
row(checks(PR, CI), ['42', P, C]) :-
    pr(P, PR), ci(C, CI), dif(checks(PR, CI), checks(merged, green)).
row(next(Task, Project), ['9', T, P]) :-
    task(T, Task), project(P, Project).
row(risk(Level), ['7', R]) :- risk(R, Level).

record(message(Task, Project, Platform, PR, CI, NextTask, NextProject, Risk),
       _{task:Task, project:Project, platform:Platform, pr:PR, ci:CI,
         next_task:NextTask, next_project:NextProject, risk:Risk}).

body(message(Task, Project, Platform, PR, CI, NextTask, NextProject, Risk),
     [Done, Checks, Next|RiskLines]) :-
    row(done(Task, Project, Platform), Done),
    row(checks(PR, CI), Checks),
    row(next(NextTask, NextProject), Next),
    risk_lines(Risk, RiskLines).

risk_lines(Risk, []) :- default(risk, Risk).
risk_lines(Risk, [Line]) :- row(risk(Risk), Line).

codec(encode, JSON, Lines) :-
    dict_pairs(JSON, _, Pairs),
    pairs_keys(Pairs, [ci, next_project, next_task, platform, pr, project, risk, task]),
    record(Message, JSON),
    body(Message, Rows),
    maplist(atomic_list_concat_with_space, Rows, Lines).
codec(decode, Lines, JSON) :-
    maplist(atomic_list_concat_with_space, Rows, Lines),
    body(Message, Rows),
    record(Message, JSON).

atomic_list_concat_with_space(Words, Line) :- atomic_list_concat(Words, ' ', Line).

main :-
    current_prolog_flag(argv, [Operation]),
    catch(
        (json_read_dict(current_input, Input, [value_string_as(atom)]),
         once(codec(Operation, Input, Result)),
         json_write_dict(current_output, Result, [width(0)]), nl),
        _, fail
    ), !.
main :- halt(2).
