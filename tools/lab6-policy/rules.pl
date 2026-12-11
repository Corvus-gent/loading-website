:- use_module(library(http/json)).

% Identity keys map to existing Node rule types. No email or verifier belongs here.
identity(internal).
identity(legacy).
rule(allow, internal).
rule(allow, legacy).

classification(internal, internal).
classification(legacy, external).

valid :-
    forall(rule(Result, Key), (memberchk(Result, [allow, deny]), identity(Key))),
    \+ (rule(allow, Key), rule(deny, Key)),
    classification(internal, internal),
    rule(allow, internal),
    rule(allow, legacy).

main :-
    ( valid ->
        findall(Key, rule(allow, Key), Allowed),
        findall(Key, rule(deny, Key), Denied),
        json_write_dict(current_output, _{allow:Allowed, deny:Denied}, [width(0)]),
        nl
    ; halt(1)
    ).

:- begin_tests(policy).
test(default_policy) :- valid.
test(internal_and_external_are_disjoint) :-
    \+ (classification(Key, internal), classification(Key, external)).
:- end_tests(policy).
