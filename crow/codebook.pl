% Crow Wire v1. All atoms are public protocol labels, never arbitrary user text.
:- use_module(library(http/json)).
:- use_module(library(pairs)).
:- use_module(library(apply)).
:- use_module(library(dif)).
:- use_module(library(lists)).

msg(0, lossless, [json]).
msg(12, done, [task, project, platform]).
msg(41, merged_green, []).
msg(42, checks, [pr, ci]).
msg(9, next, [task, project]).
msg(7, risk, [level]).
code_phrase(41, 'pull request merged, CI green').
default(risk, none).
template(12, '#12(task,project,platform)').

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
    maplist(plain_record, Lines, Plain),
    maplist(atomic_list_concat_with_space, Rows, Plain),
    body(Message, Rows),
    record(Message, JSON).
% Local code for template and reference handling.
codec(template, JSON, [Template|Tail]) :-
    codec(encode, JSON, [First|Tail]),
    atomic_list_concat(['12'|Args], ' ', First),
    atomic_list_concat(Args, ',', Parameters),
    atomic_list_concat(['#12(', Parameters, ')'], Template).
codec(delta, Input, Edits) :-
    codec(encode, Input.base, Old),
    codec(encode, Input.status, New),
    row_edits(Old, New, Edits).
codec(resolve, Input, JSON) :-
    codec(encode, Input.base, Old),
    maplist(edit, Input.edits, Changes),
    edit_rows(Old, Changes, New),
    codec(decode, New, JSON),
    % A single canonical spelling rejects duplicates, reordering and no-op edits.
    row_edits(Old, New, Input.edits).
codec(facts, JSON, Report) :-
    codec(encode, JSON, _),
    record(message(Task, Project, Platform, PR, CI, NextTask, NextProject, Risk), JSON),
    next_action(Risk, Action),
    Report = _{
        facts: [Task, Project, Platform, PR, CI, NextTask, NextProject, Risk],
        action: [Action, NextTask, NextProject]
    }.

next_action(none, proceed).
next_action(review, request_review).
next_action(blocked, hold).

plain_record(Line, Plain) :-
    atom_concat('#12(', Rest, Line), !,
    atom_concat(Parameters, ')', Rest),
    atomic_list_concat([A,B,C], ',', Parameters),
    atomic_list_concat(['12',A,B,C], ' ', Plain).
plain_record(Line, Line).

row_edits([D0,C0,N0|R0], [D,C,N|R], Edits) :-
    replacement(D0, D, DE), replacement(C0, C, CE), replacement(N0, N, NE),
    risk_edit(R0, R, RE),
    append([DE,CE,NE,RE], Edits).

replacement(Old, New, Edits) :-
    ( Old == New -> Edits = [] ; atom_concat('+', New, Edit), Edits = [Edit] ).
risk_edit([], [], []).
risk_edit([_], [], ['-7']).
risk_edit(Old, [New], Edits) :- replacement(Old, New, Edits).

edit('-7', risk-[]).
edit(Edit, Group-Value) :-
    atom_concat('+', Row, Edit),
    atomic_list_concat([Id|_], ' ', Row),
    edit_group(Id, Group, Row, Value).

edit_group('12', done, Row, Row).
edit_group('41', checks, Row, Row).
edit_group('42', checks, Row, Row).
edit_group('9', next, Row, Row).
edit_group('7', risk, Row, [Row]).

edit_rows([D0,C0,N0|R0], Changes, [D,C,N|R]) :-
    edit_or_keep(done, Changes, D0, D),
    edit_or_keep(checks, Changes, C0, C),
    edit_or_keep(next, Changes, N0, N),
    edit_or_keep(risk, Changes, R0, R).
edit_or_keep(Group, Changes, Old, New) :-
    ( memberchk(Group-New, Changes) -> true ; New = Old ).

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
