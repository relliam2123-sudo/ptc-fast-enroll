// =====================================================================
// Student Guide tab
// =====================================================================

const guidePanel = () => {
    $('#panel').innerHTML = `<h3>Requirements</h3>${reqHTML()}<h3 style="margin-top:18px">Step-by-step enrollment process</h3>${processHTML()}`;
};
