Apply 0019 and 0020 in staging before enabling features. Grant permissions separately only to a confirmed adult affiliate buyer account by verified UUID. Both default off. The dashboard at /affiliate uses the normal user login. No CEO password is required.

    update public.affiliate_members set fan_pass=true, review_ids=true where owner_id='<approved-uuid>' and enabled returning owner_id;

Set either flag false to revoke that grant. Existing signed media URLs and issued live tokens can remain valid until expiry. The fan directory links to real public profiles and live rooms. It does not cover gifts, tips, or other purchases. Use the affiliate directory and creator profiles for included content. Standard feed checkout remains unchanged.

ID review is limited to pending referred creators, including those attributed before a campaign was paused. Confirm reviewer privacy authorization before enabling. Test with synthetic ID fixtures only. Check /verify → /affiliate/reviews and /ceo#ids → /verify and /creator, including rejection, resubmission, approval, competing decisions, unrelated creator, banned user and revoked access. Check ID document handling, private storage and orphaned uploads before launch. Do not remove uploaded objects blindly after network errors.

Rollback by disabling both grants and reverting application code. Retain review history.